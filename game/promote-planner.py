"""Promote only the exact administrator-approved release asset. Keep old planner as archive."""
import json, os, subprocess, urllib.request, tempfile, hashlib
repo=os.environ['GITHUB_REPOSITORY']
base=f'repos/{repo}/releases'
def gh(*args):return subprocess.check_output(['gh',*args])
def assets():return {a['name']:a for a in json.loads(gh('api',base+'/tags/planograms'))['assets']}
def rename(a,name):gh('api','--method','PATCH',base+'/assets/'+str(a['id']),'-f','name='+name)
def main():
 req=urllib.request.Request('https://sypbbocvdbqjkzdpbdty.supabase.co/rest/v1/pog_planner_promotions?select=*&order=approved_at.desc&limit=1',headers={'apikey':'sb_publishable_ZJcBvJAQyjtC18nR4mM4TQ_dPj3gAjS'})
 with urllib.request.urlopen(req,timeout=25) as r: rows=json.load(r)
 if not rows:return
 r=rows[0]; oldid=int(r['current_asset_id']); newid=int(r['next_asset_id']); sha=r['next_sha256']; archive=f'planner-archive-{oldid}.pdf'
 a=assets(); old=a.get('planner.pdf'); nxt=a.get('nextplanner.pdf')
 if old and old['id']==newid:
  # Recover a missed dispatch only if publication hasn't yet caught up.
  try:
   with urllib.request.urlopen('https://dorkzdotnet.github.io/POG-Finder-Universal/planograms/manifest.json',timeout=20) as response: live=json.load(response)
   if live['files']['planner']['asset_id']==newid:return
  except Exception:pass
  gh('workflow','run','planograms-pages.yml','--ref','main');return
 if not nxt or nxt['id']!=newid or nxt['state']!='uploaded':return
 if old and old['id']!=oldid:return
 if old and archive in a:return
 if not old and a.get(archive,{}).get('id')!=oldid:return
 with tempfile.TemporaryDirectory() as d:
  p=os.path.join(d,'next.pdf')
  with open(p,'wb') as f:subprocess.run(['gh','api',base+'/assets/'+str(newid),'-H','Accept: application/octet-stream'],stdout=f,check=True)
  with open(p,'rb') as f:
   if f.read(5)!=b'%PDF-':raise ValueError('Invalid PDF')
   f.seek(0); digest=hashlib.file_digest(f,'sha256').hexdigest()
  if digest!=sha or os.path.getsize(p)!=nxt['size']:raise ValueError('Approved digest or size does not match')
  subprocess.run(['pdfinfo',p],check=True,stdout=subprocess.DEVNULL)
 a2=assets()
 def snapshot(items):
  return {k:tuple(v.get(x) for x in ('id','state','size','digest','updated_at')) for k,v in items.items() if k in ('planner.pdf','nextplanner.pdf',archive)}
 if snapshot(a2)!=snapshot(a):raise RuntimeError('Release changed during validation; retry safely')
 if old:rename(old,archive)
 try:rename(nxt,'planner.pdf')
 except Exception:
  # Verify actual state before attempting to restore an old planner.
  after=assets()
  if not after.get('planner.pdf') and after.get(archive,{}).get('id')==oldid:rename(after[archive],'planner.pdf')
  raise
 gh('workflow','run','planograms-pages.yml','--ref','main')
if __name__=='__main__':main()
