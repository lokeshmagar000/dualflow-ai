/**
 * SPARE TOPICS (owner, 2026-12-23: "the script must not repeat"; TOPIC_REPEAT=off = not used).
 *
 * When the AI offers only repeated ideas, the last one used to be made anyway: that is how the tigers came back.
 * Now the first topic of this list that we have not made lately is used. The list is only a starting point: the
 * research step still checks every fact and number before the script is written.
 * To add one: a Nepal subject we have no video about, one number or record, easy to film.
 */
import type { TopicIdea } from "./topic";
import { repeatedTopic, type RecentTopic } from "./topic-repeat";

const spare = (title: string, hook: string, notes: string): TopicIdea => ({ title, hook, notes, person: "" });

export const SPARE_TOPICS: TopicIdea[] = [
  spare("Why Nepal's clocks run 15 minutes ahead of India", "Only 15 minutes apart, on purpose.", "Nepal Time is UTC+5:45, one of the few time zones with a 45-minute offset. Show why Nepal chose its own time."),
  spare("Why sea fossils lie 4,000 meters high in Nepal", "4,000 meters up, you find sea animals.", "Shaligram ammonite fossils in Mustang: the Himalayas were once the bottom of the Tethys Sea."),
  spare("Why Lukla's runway is only 527 meters long", "Just 527 meters to stop a plane.", "The sloped runway at the gateway to Everest, and how the slope helps planes stop and take off."),
  spare("How yaks live above 5,000 meters in Nepal", "5,000 meters high, yaks feel at home.", "Big lungs, thick wool and what yaks carry and give to mountain families."),
  spare("Why Nepal's calendar lives 57 years in the future", "57 years ahead of the world.", "The Bikram Sambat calendar, Nepal's official calendar, and its New Year in April."),
  spare("Why Nepal's dolphins are among Earth's rarest", "Nepal's only dolphins are almost blind.", "The rare Ganges river dolphins of the Karnali find fish with sound in muddy water."),
  spare("Why gharials in Chitwan have over 100 teeth", "Over 100 teeth, but only for fish.", "One of the rarest crocodiles on Earth, and the breeding center in Chitwan that releases young gharials."),
  spare("Why Rara, Nepal's biggest lake, sits near 3,000 meters", "Nepal's biggest lake hides near the clouds.", "Rara Lake in Mugu at about 2,990 meters: clear blue water, forest and few visitors."),
  spare("Why Thorong La pass is higher than Mont Blanc", "5,416 meters: hikers walk over it.", "The highest point of the Annapurna Circuit, reached on foot without climbing gear."),
];

/** The first spare topic that repeats nothing we made lately, or null when all were used. */
export function spareTopic(recent: RecentTopic[], opts: { now?: Date; days?: number } = {}): TopicIdea | null {
  return SPARE_TOPICS.find((t) => !repeatedTopic(t.title, recent, { ...opts, hook: t.hook })) ?? null;
}
