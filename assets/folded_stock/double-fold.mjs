/**
 * Build rigid, single-cut silhouettes with opposite outward folds about x=0.
 * Supply CCW XY outlines that each cross the cut once at the horizontal foot
 * and once above it, and an XZ patch wound to face up.
 */
export function doubleFold({main, secondary, patch, thickness, riseEnd=.45}) {
  if(!(thickness>0 && riseEnd>0 && riseEnd<1)) throw Error('Invalid double-fold stock or rise beat');
  const edge=(z,x0,x1)=>[[x0,thickness,z],[x1,thickness,z]];
  const vertical=z=>[[0,thickness,z],[0,thickness+1,z]];
  const split=(outline,sign)=>outline.flatMap(([x,y],i)=>{
    const [nextX,nextY]=outline[(i+1)%outline.length];
    const points=sign*x>=0?[[x,y]]:[];
    if(x*nextX<0) points.push([0,y+(nextY-y)*(-x)/(nextX-x)]);
    return points;
  });
  const panels=[{id:'patch',vertices:patch.map(([x,z])=>[x,thickness,z])}];
  for(const [id,outline,side,z,pivot] of [
    ['main',main,-1,0,-thickness],['secondary',secondary,1,thickness,thickness],
  ]){
    const fixed=split(outline,side);
    const foot=fixed.filter(([,y])=>y===0).map(([x])=>x);
    const moving=split(outline,-side);
    if(foot.length!==2 || [fixed,moving].some(half=>half.filter(([x])=>x===0).length!==2))
      throw Error('A double-fold silhouette needs one continuous centre cut and a flat foot');
    panels.push({id,parent:'patch',edge:edge(-thickness,...foot),beat:[0,riseEnd],
      vertices:fixed.map(([x,y])=>[x,thickness+y,z])});
    panels.push({id:id+'-fold',parent:id,edge:vertical(pivot),beat:[riseEnd,1],
      vertices:moving.map(([x,y])=>[z-pivot,thickness+y,pivot-x])});
  }
  return panels;
}

