"""Fit once, without the held-out queries, test evidence texts or test trials."""
import json,sys
from pathlib import Path
from sklearn.linear_model import LogisticRegression
x,y=zip(*json.loads(Path('features.json').read_text()))
m=LogisticRegression(class_weight='balanced',C=2,max_iter=1500,tol=1e-7).fit(x,y)
obj={'classes':m.classes_.tolist(),'coef':m.coef_.round(7).tolist(),'intercept':m.intercept_.round(7).tolist()}
out=Path(sys.argv[1])
assert not out.exists()
out.write_text(json.dumps(obj,separators=(',',':'))+'\n')
print(m.classes_,len(x))
