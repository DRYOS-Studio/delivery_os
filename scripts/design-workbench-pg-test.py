#!/usr/bin/env python3
"""Real migration/RLS probe; own Docker id, no network/ports/remote config."""
import pathlib
import subprocess
import sys
import uuid
ROOT = pathlib.Path(__file__).resolve().parents[1]
NAME = 'dos-design-' + uuid.uuid4().hex[:12]
cid = None

def run(*args, input=None):
    return subprocess.run(args, input=input, text=True, capture_output=True)

def sql(text, strict=True):
    return run('docker', 'exec', '-i', cid, 'psql', '-X', '-U', 'postgres', '-v', 'ON_ERROR_STOP=' + ('1' if strict else '0'), input=text)

def checked(text):
    r = sql(text)
    print(r.stdout, flush=True)
    print(r.stderr, file=sys.stderr, flush=True)
    if r.returncode:
        raise RuntimeError('SQL probe failed')

try:
    r = run('docker', 'run', '-d', '--name', NAME, '--network', 'none', '-e', 'POSTGRES_PASSWORD=isolated-fixture-only', 'postgres:17')
    if r.returncode:
        raise RuntimeError(r.stderr)
    cid = r.stdout.strip()
    for _ in range(90):
        logs = run('docker', 'logs', cid)
        if 'PostgreSQL init process complete' in logs.stdout + logs.stderr:
            break
        subprocess.run(['sleep', '1'])
    r = run('docker', 'exec', cid, 'sh', '-c', 'for i in $(seq 1 60); do pg_isready -U postgres -q && exit 0; sleep 1; done; exit 1')
    if r.returncode:
        raise RuntimeError(r.stderr)
    checked((ROOT / 'scripts/isolated-pg-bootstrap.sql').read_text())
    # Supabase default: new public tables are granted to API roles; migrations REVOKE where needed.
    checked('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;')
    for f in sorted((ROOT / 'supabase/migrations').glob('*.sql')):
        if '--before-feature' in sys.argv and f.name >= '20261203173100':
            break
        historical = f.name == '20261126130000_operations_catalog_group.sql'
        r = sql(f.read_text(), strict=not historical)
        errors = [line for line in r.stderr.splitlines() if 'ERROR:' in line]
        if historical:
            if errors != ['ERROR:  language "plplpgsql" does not exist']:
                raise RuntimeError(f'{f.name}: {errors}')
            print('KNOWN HISTORICAL ERROR exact LANGUAGE plplpgsql', flush=True)
        elif r.returncode or errors:
            raise RuntimeError(f'{f.name}: {r.stderr}')
    if '--before-feature' not in sys.argv:
        for f in sorted((ROOT / 'supabase/migrations').glob('20261203173*.sql')):
            checked(f.read_text())
            print('PASS reapplied ' + f.name, flush=True)
    checked('GRANT USAGE ON SCHEMA public, auth TO authenticated, anon; GRANT USAGE ON SCHEMA storage TO authenticated, anon; GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated, anon;')
    checked((ROOT / 'scripts/external-task-assignees/check.sql').read_text())
    checked((ROOT / 'scripts/design-workbench/check.sql').read_text())
    checked((ROOT / 'scripts/design-workbench/workflow-check.sql').read_text())
    print('PASS all design SQL assertions', flush=True)
finally:
    if cid:
        r = run('docker', 'rm', '-f', cid)
        if r.returncode:
            print('CLEANUP FAILED owned container ' + cid, file=sys.stderr)
