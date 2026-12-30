# Makes the two models smaller: only the letters of scripts with cases, and weights in half precision.
import onnx,numpy as np,unicodedata,sys
from onnx import numpy_helper as nh,helper as h,TensorProto as T
source,to=sys.argv[1:] # the folder models of the package rapidocr 3.10.1, and where to put the results
def shrink(m):
    g=m.graph;casts=[]
    for i in g.initializer:
        if i.data_type==T.FLOAT and np.prod(i.dims)>500:
            a=nh.to_array(i).astype(np.float16);n=i.name;i.CopyFrom(nh.from_array(a,n+'.half'));casts.append(h.make_node('Cast',[n+'.half'],[n],to=T.FLOAT))
    for c in reversed(casts): g.node.insert(0,c)
d=onnx.load(source+'/PP-OCRv6_det_small.onnx');shrink(d);del d.metadata_props[:];onnx.save(d,to+'/find.onnx')
m=onnx.load(source+'/PP-OCRv6_rec_small.onnx')
ch=[p.value for p in m.metadata_props][0].split('\n');assert len(ch)==18708
def ok(c):
    if len(c)!=1:return False
    n=unicodedata.name(c,'');return n.startswith(('LATIN ','GREEK ','CYRILLIC ')) and 'FULLWIDTH' not in n and unicodedata.category(c) in('Lu','Ll','Lt') or c in "0123456789'’`´-–—.,:;&()/!?\"“”#+"
keep=[0]+[i+1 for i,c in enumerate(ch) if ok(c)]+[18709]
print(len(keep),''.join(ch[i-1] for i in keep[1:-1]))
for i in m.graph.initializer:
    if i.name=='linear_8.w_0':i.CopyFrom(nh.from_array(nh.to_array(i)[:,keep],i.name))
    elif i.name=='linear_8.b_0':i.CopyFrom(nh.from_array(nh.to_array(i)[keep],i.name))
for v in list(m.graph.output)+list(m.graph.value_info):
    for x in v.type.tensor_type.shape.dim:
        if x.dim_value==18710:x.dim_value=len(keep)
shrink(m);del m.metadata_props[:];onnx.checker.check_model(m);onnx.save(m,to+'/read.onnx')
open(to+'/letters.txt','w').write(''.join(ch[i-1] for i in keep[1:-1])+' ')
