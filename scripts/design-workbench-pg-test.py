#!/usr/bin/env python3
"""Real migration/RLS probe; own Docker id, no network/ports/remote config."""
import base64
import hashlib
import hmac
import json
import pathlib
import secrets
import time
import subprocess
import sys
import uuid
from typing import Any
from concurrent.futures import ThreadPoolExecutor
ROOT = pathlib.Path(__file__).resolve().parents[1]
NAME = 'dos-design-' + uuid.uuid4().hex[:12]
cid = None
rest_cid = None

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
        # Replay in migration order: the candidate intentionally replaces one old guard.
        checked((ROOT / 'supabase/migrations/20261203204500_mcp_design_delivery_versions.sql').read_text())
        print('PASS candidate restored after historical reapply', flush=True)
    checked('GRANT USAGE ON SCHEMA public, auth TO authenticated, anon; GRANT USAGE ON SCHEMA storage TO authenticated, anon; GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated, anon;')
    checked((ROOT / 'scripts/external-task-assignees/check.sql').read_text())
    checked((ROOT / 'scripts/design-workbench/check.sql').read_text())
    checked((ROOT / 'scripts/design-workbench/workflow-check.sql').read_text())
    checked((ROOT / 'scripts/design-workbench/mcp-delivery-check.sql').read_text())
    # Concurrent writers use independent psql sessions and the same task lock.
    def concurrent_delivery(label):
        return sql("BEGIN; SELECT set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true); SET LOCAL ROLE authenticated; "
                   "SELECT public.register_design_delivery_version('dd000000-0000-4000-8000-000000000003',NULL,'" + label + "',NULL); SELECT pg_sleep(0.2); COMMIT;")
    with ThreadPoolExecutor(max_workers=2) as pool:
        for result in pool.map(concurrent_delivery, ['Concurrent A', 'Concurrent B']):
            if result.returncode:
                raise RuntimeError(result.stderr)
    checked("DO $$ BEGIN IF NOT (SELECT count(*)=6 AND count(DISTINCT version_no)=6 AND max(version_no)=6 AND count(*) FILTER(WHERE is_current)=1 FROM public.task_delivery_versions WHERE task_id='dd000000-0000-4000-8000-000000000003') THEN RAISE EXCEPTION 'concurrent versions failed'; END IF; END $$;")
    print('PASS concurrent registrations preserve single current and sequence', flush=True)
    checked("DO $$ BEGIN IF NOT (SELECT status='doing' AND design_approved_version_id IS NULL AND design_approved_by IS NULL AND design_approved_at IS NULL FROM public.tasks WHERE id='dd000000-0000-4000-8000-000000000003') THEN RAISE EXCEPTION 'new version did not leave review'; END IF; END $$;")
    fingerprint_sql = "SELECT md5(coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.id)::text,'')) FROM public.task_delivery_versions v;"
    before = sql(fingerprint_sql)
    if before.returncode:
        raise RuntimeError(before.stderr)
    checked((ROOT / 'supabase/migrations/20261203204500_mcp_design_delivery_versions.sql').read_text())
    after = sql(fingerprint_sql)
    if after.returncode or before.stdout != after.stdout:
        raise RuntimeError('reapply changed populated history')
    print('PASS reapplied candidate with populated history unchanged', flush=True)
    # Real REST PATCH in the owned PostgreSQL network namespace: no host ports,
    # no outside network. JWTs are ephemeral, generated only for this fixture.
    checked("""CREATE FUNCTION public.design_rest_probe_claims() RETURNS void LANGUAGE sql AS $$
      SELECT set_config('request.jwt.claim.sub',current_setting('request.jwt.claims',true)::jsonb->>'sub',true);
    $$;
    GRANT EXECUTE ON FUNCTION public.design_rest_probe_claims() TO authenticated,anon;
    INSERT INTO public.tasks(id,operation_id,frente_id,title,status) VALUES
      ('dd000000-0000-4000-8000-000000000091','0b000000-0000-4000-8000-000000000001','ff000000-0000-4000-8000-000000000001','REST General done','done'),
      ('dd000000-0000-4000-8000-000000000092','0b000000-0000-4000-8000-000000000001','ff000000-0000-4000-8000-000000000001','REST General review','review');""")
    secret = secrets.token_urlsafe(48)
    r = run('docker','run','-d','--name',NAME+'-rest','--network','container:'+cid,
            '-e','PGRST_DB_URI=postgres://postgres:isolated-fixture-only@127.0.0.1:5432/postgres',
            '-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=anon',
            '-e','PGRST_DB_PRE_REQUEST=public.design_rest_probe_claims',
            '-e','PGRST_JWT_SECRET='+secret,'postgrest/postgrest:v14.18')
    if r.returncode:
        raise RuntimeError(r.stderr)
    rest_cid = r.stdout.strip()
    pid = run('docker','inspect','--format','{{.State.Pid}}',cid).stdout.strip()
    def b64(value):
        return base64.urlsafe_b64encode(value).rstrip(b'=')
    payload = b64(json.dumps({'role':'authenticated','sub':'22222222-2222-4222-8222-222222222222','exp':int(time.time())+600}).encode())
    signing_input = b64(b'{"alg":"HS256","typ":"JWT"}')+b'.'+payload
    token = (signing_input+b'.'+b64(hmac.new(secret.encode(),signing_input,hashlib.sha256).digest())).decode()
    def rest(method, path, body=None, authenticated=True) -> tuple[int, Any]:
        args = ['nsenter','-t',pid,'-n','curl','-sS','--max-time','5','-X',method,
                'http://127.0.0.1:3000/'+path,'-H','Content-Type: application/json','-H','Prefer: return=representation','-w','\n%{http_code}']
        if authenticated:
            args += ['-H','Authorization: Bearer '+token]
        if body is not None:
            args += ['--data',json.dumps(body)]
        response = run(*args)
        if response.returncode:
            return 0, response.stderr
        text, code = response.stdout.rsplit('\n',1)
        return int(code), json.loads(text) if text else None
    for _ in range(60):
        status, _ = rest('GET','tasks?limit=0')
        if status == 200:
            break
        time.sleep(0.2)
    else:
        raise RuntimeError('owned REST probe did not become ready: '+str((status,_))+' / '+run('docker','logs',rest_cid).stderr)
    design_patch = dict(task_kind='design',design_briefing='B',design_copy='C',design_format='Post',
                        design_dimensions='1x1',design_quantity=1,design_reviewer_id='22222222-2222-4222-8222-222222222222')
    # Independent reproduction against the original guard, then reinstall the
    # candidate and exercise exactly the same HTTP request. Never touches remote DB.
    old_sql = (ROOT / 'supabase/migrations/20261203173200_task_design_workflow_files.sql').read_text()
    old_guard = old_sql.split('CREATE OR REPLACE FUNCTION public.guard_design_workflow()',1)[1].split('END $$;',1)[0]
    checked('CREATE OR REPLACE FUNCTION public.guard_design_workflow()'+old_guard+'END $$;')
    status, body = rest('PATCH','tasks?id=eq.dd000000-0000-4000-8000-000000000091',design_patch)
    if status != 200 or not body or body[0]['status'] != 'done' or body[0]['task_kind'] != 'design':
        raise RuntimeError('REST baseline did not reproduce inherited done bypass: '+str((status,body)))
    print('PASS REST RED original guard reproduces inherited done bypass',flush=True)
    checked("UPDATE public.tasks SET task_kind='general',design_briefing=NULL,design_copy=NULL,design_format=NULL,design_dimensions=NULL,design_quantity=NULL,design_reviewer_id=NULL WHERE id='dd000000-0000-4000-8000-000000000091';")
    checked((ROOT / 'supabase/migrations/20261203204500_mcp_design_delivery_versions.sql').read_text())
    for suffix, initial in [('91','doing'),('92','todo')]:
        path = 'tasks?id=eq.dd000000-0000-4000-8000-0000000000'+suffix
        status, body = rest('PATCH',path,design_patch)
        if status != 403 or body.get('code') != '42501' or 'status inicial' not in body.get('message',''):
            raise RuntimeError('REST conversion failed to refuse inherited status: '+str((status,body)))
        print('PASS REST inherited conversion refused '+suffix,flush=True)
        status, body = rest('GET',path)
        if status != 200 or len(body) != 1 or body[0]['task_kind'] != 'general':
            raise RuntimeError('REST rejected conversion mutated row')
        status, body = rest('PATCH',path,{**design_patch,'status':initial})
        if status != 200 or not body or body[0]['status'] != initial:
            raise RuntimeError('REST valid initial conversion refused: '+str((status,body)))
        status, body = rest('GET',path)
        if status != 200 or len(body) != 1 or body[0]['task_kind'] != 'design' or body[0]['status'] != initial or any(body[0][key] is not None for key in ['design_approved_version_id','design_approved_by','design_approved_at']):
            raise RuntimeError('REST conversion readback not unapproved Design')
        print('PASS REST explicit initial conversion readback '+initial,flush=True)
    print('PASS all design SQL assertions', flush=True)
finally:
    if rest_cid:
        if run('docker','rm','-f',rest_cid).returncode or run('docker','inspect',rest_cid).returncode == 0:
            raise RuntimeError('owned REST container cleanup failed')
        print('PASS owned REST container cleanup verified',flush=True)
    if cid:
        r = run('docker', 'rm', '-f', cid)
        if r.returncode:
            print('CLEANUP FAILED owned container ' + cid, file=sys.stderr)
            raise RuntimeError('owned container cleanup failed')
        if run('docker', 'inspect', cid).returncode == 0:
            raise RuntimeError('owned container still exists after cleanup')
        print('PASS owned container cleanup verified', flush=True)
