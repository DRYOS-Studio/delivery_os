#!/usr/bin/env python3
"""Replay real migrations and RLS tests in our own network-isolated Postgres.
No host ports, existing databases, environment files or remote credentials.
Usage: python3 scripts/external-task-assignees-pg-test.py [--baseline]
"""
import pathlib
import subprocess
import sys
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[1]
NAME = 'dos-external-assignees-' + uuid.uuid4().hex[:12]
MIGRATION = '20261203120000_external_task_assignees.sql'

def run(*args, input=None, check=True):
    return subprocess.run(args, input=input, text=True, capture_output=True, check=check)

def sql(text, strict=True):
    return run('docker', 'exec', '-i', NAME, 'psql', '-X', '-U', 'postgres', '-v',
               'ON_ERROR_STOP=' + ('1' if strict else '0'), input=text, check=False)

try:
    run('docker', 'run', '-d', '--name', NAME, '--network', 'none', '-e',
        'POSTGRES_PASSWORD=isolated-fixture-only', 'postgres:17')
    run('docker', 'exec', NAME, 'sh', '-c',
        'for i in $(seq 1 60); do pg_isready -U postgres -q && exit 0; sleep 1; done; exit 1')
    bootstrap = sql((ROOT / 'scripts/isolated-pg-bootstrap.sql').read_text())
    if bootstrap.returncode:
        raise RuntimeError(bootstrap.stderr)
    for f in sorted((ROOT / 'supabase/migrations').glob('*.sql')):
        if '--baseline' in sys.argv and f.name >= MIGRATION:
            break
        historical = f.name == '20261126130000_operations_catalog_group.sql'
        result = sql(f.read_text(), strict=not historical)
        errors = [line for line in result.stderr.splitlines() if 'ERROR:' in line]
        if historical:
            if errors != ['ERROR:  language "plplpgsql" does not exist']:
                raise RuntimeError(f'{f.name}: unexpected historical errors {errors}')
            print('KNOWN HISTORICAL ERROR: LANGUAGE plplpgsql (later fixed by existing migration)')
        elif result.returncode or errors:
            raise RuntimeError(f'{f.name}: {result.stderr}')
    if '--baseline' not in sys.argv:
        result = sql((ROOT / 'supabase/migrations' / MIGRATION).read_text())
        if result.returncode:
            raise RuntimeError('Reapplication: ' + result.stderr)
        print('PASS migration reapplied')
    result = sql('GRANT USAGE ON SCHEMA public, auth TO authenticated, anon; '
                 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, anon; '
                 + (ROOT / 'scripts/external-task-assignees/check.sql').read_text())
    print(result.stdout)
    print(result.stderr, file=sys.stderr)
    if result.returncode:
        sys.exit(1)
    print('PASS all SQL assertions')
finally:
    result = run('docker', 'rm', '-f', NAME, check=False)
    if result.returncode:
        print('Cleanup failed for owned container ' + NAME, file=sys.stderr)
