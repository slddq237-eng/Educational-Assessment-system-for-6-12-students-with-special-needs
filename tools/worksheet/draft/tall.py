import sys,zipfile,re
i=zipfile.ZipFile(sys.argv[1]);o=zipfile.ZipFile(sys.argv[2],'w')
for n in i.namelist():
    b=i.read(n)
    if n=='word/document.xml':b=re.sub(rb'w:line="(\d+)" w:lineRule="auto"',lambda m:b'w:line="%d" w:lineRule="auto"'%(int(m[1])*1.18),b)
    o.writestr(n,b)
o.close()
