// MIT. Exclude abstracts containing contact details or unclear reuse notices.
// This changes previews only. No ranking or indexed document is removed.
const fs=require('node:fs'),z=require('node:zlib');
const file=__dirname+'/windows/open.bin';
const rows=JSON.parse(z.gunzipSync(fs.readFileSync(file)));
const safe=rows.filter(([i,license,text])=>license==='cc-by'&&!/sk-[a-z0-9_-]{16,}|@|all rights reserved|no redistribution|noncommercial|non-commercial|by-nc|by-nd|by-sa|no derivatives|permission required|https?:\/\/[^\s]+[?&](?:token|key|auth|signature)=/i.test(text));
fs.writeFileSync(file,z.gzipSync(Buffer.from(JSON.stringify(safe))));
console.log(safe.length,'licensed previews')
