import { g } from '../components/paper-stage.mjs';
import { paintFace } from '../components/spatial-paper.mjs';
import { paintOccluded } from './occlusion.mjs';

export function drawDepthFaces(project, faces, options) {
  paintOccluded(g, project, faces.map(face => ({
    ...face, paint: projected => paintFace(project, face, projected),
  })), options);
}
