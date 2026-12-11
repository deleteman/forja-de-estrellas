// Los pasos de la terraformación en el orden en que se hacen (anexo 1 § 4).
import { airStep } from './air';
import { soilStep } from './soil';
import { temperatureStep } from './temperature';
import type { StepContext, StepId, TerraformStep } from './types';
import { waterStep } from './water';

export const TERRAFORM_STEPS: readonly TerraformStep[] = [
  temperatureStep,
  waterStep,
  airStep,
  soilStep,
];

export function stepById(id: StepId): TerraformStep | undefined {
  return TERRAFORM_STEPS.find((s) => s.id === id);
}

/** Los pasos que le faltan al planeta, en orden. */
export function missingSteps(c: StepContext): StepId[] {
  return TERRAFORM_STEPS.filter((s) => s.units(c) > 0).map((s) => s.id);
}
