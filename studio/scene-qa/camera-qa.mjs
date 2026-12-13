const distance = (a,b) => Math.hypot(...a.map((value,i)=>value-b[i]));
const difference = (a,b) => a.map((value,i)=>value-b[i]);

export function cameraIssues(samples, {width,height,margin=8,minOccupancy=.008,maxSpeed,maxAcceleration,dt}) {
  const issues=[];
  for(const [index,sample] of samples.entries()) {
    for(const [id,vertices] of Object.entries(sample.subjects)) {
      if(!vertices.length || vertices.some(([x,y,z])=>!Number.isFinite(x+y+z)||z<=0||
        x<margin||y<margin||x>width-margin||y>height-margin)) {
        issues.push({index,id,code:'out_of_frame'});
        continue;
      }
      const coordinates=axis=>vertices.map(point=>point[axis]);
      const span=axis=>Math.max(...coordinates(axis))-Math.min(...coordinates(axis));
      if(span(0)*span(1)/(width*height)<minOccupancy) issues.push({index,id,code:'too_small'});
    }
    const previous=samples[index-1];
    if(previous && distance(sample.eye,previous.eye)/dt>maxSpeed) issues.push({index,code:'camera_speed'});
    const earlier=samples[index-2];
    if(earlier && distance(difference(sample.eye,previous.eye),difference(previous.eye,earlier.eye))/dt**2>maxAcceleration) {
      issues.push({index,code:'camera_acceleration'});
    }
  }
  return issues;
}
