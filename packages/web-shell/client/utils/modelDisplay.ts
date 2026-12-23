import { describeModel } from '../tenrouter/modelDisplay';

export function getModelDisplayName(modelId: string): string {
  return describeModel(modelId).label;
}
