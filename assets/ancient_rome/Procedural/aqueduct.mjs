export const masonry = ['#dcb27c','#e7bf8a','#d2a774'];
export const materials = {
  ground:'#91924e', soil:'#95653f', stone:'#d5aa76', light:'#ebc58c',
  water:'#3d9b91', rim:'#efcf9b', clay:'#a95235', plaster:'#e7c194',
  shrub:'#687239', cypress:'#4d6039', bronze:'#947341'
};

// Each step is a thin masonry slice with a shared masonry grade.
export function arcadeSlices({left,span,radius,spring,top,z,depth,steps=16}) {
  const count = 3*steps;
  return Array.from({length:count}, (_,i) => {
    const x = left+(i+.5)*span/steps;
    const dx = (i%steps+.5)*span/steps-span/2;
    const bottom = Math.abs(dx)<radius ? spring+Math.sqrt(radius**2-dx**2) : 0;
    return {origin:[x,bottom,z],size:[span/steps,top-bottom,depth],color:masonry[i%3]};
  });
}
