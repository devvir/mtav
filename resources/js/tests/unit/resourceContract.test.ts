import type { ChatMessage, ChatPerson } from '@/components/chat/types';
import type {
  Family,
  Invitation,
  LotteryRun,
  Media,
  Notification,
  Person,
  Plan,
  Project,
  ProjectEvent,
  Unit,
  UnitType,
} from '@/types/models';
import samples from '@/types/resources.json';
import { describe, expect, it } from 'vitest';

/**
 * What the server sends is what the pages read. Each sample is what a Resource sent, every key
 * it may carry included (tests/UseCases/Platform/ResourceContractTest.php checks the server
 * still sends exactly those keys); here tsc checks that each sample is its shape, and that it
 * has no key the shape lacks.
 */

/** A shape as JSON can spell it: its literal unions and tuples read as strings, numbers and lists */
type AsJson<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends boolean
      ? boolean
      : T extends readonly (infer Item)[]
        ? AsJson<Item>[]
        : T extends object
          ? { [Key in keyof T]: AsJson<T[Key]> }
          : T;

/** True only when the sample is the shape, and has no key the shape lacks */
type Is<Sample, Shape> = [Exclude<keyof Sample, keyof Shape>] extends [never]
  ? Sample extends AsJson<Shape>
    ? true
    : false
  : false;

const shapes: { [Resource in keyof typeof samples]: true } = {
  ProjectResource: true satisfies Is<typeof samples.ProjectResource, Project>,
  MemberResource: true satisfies Is<typeof samples.MemberResource, Person>,
  FamilyResource: true satisfies Is<typeof samples.FamilyResource, Family>,
  UnitTypeResource: true satisfies Is<typeof samples.UnitTypeResource, UnitType>,
  UnitResource: true satisfies Is<typeof samples.UnitResource, Unit>,
  EventResource: true satisfies Is<typeof samples.EventResource, ProjectEvent>,
  MediaResource: true satisfies Is<typeof samples.MediaResource, Media>,
  InvitationResource: true satisfies Is<typeof samples.InvitationResource, Invitation>,
  NotificationResource: true satisfies Is<typeof samples.NotificationResource, Notification>,
  LotteryRunResource: true satisfies Is<typeof samples.LotteryRunResource, LotteryRun>,
  PlanResource: true satisfies Is<typeof samples.PlanResource, Plan>,
  PersonResource: true satisfies Is<typeof samples.PersonResource, ChatPerson>,
  MessageResource: true satisfies Is<typeof samples.MessageResource, ChatMessage>,
};

describe('the Resources the pages read', () => {
  it('each have their shape', () => {
    expect(Object.keys(shapes).sort()).toEqual(Object.keys(samples).sort());
  });
});
