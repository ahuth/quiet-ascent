# Design Principles

Quiet Ascent is a chill 3D exploration platformer about discovering,
understanding, and traversing a mountain. Curiosity is the primary
motivation, and the landscape itself is central to the experience.

## Geography and World Design

- **Geography first.** Establish the underlying terrain, elevation,
  ridges, valleys, and natural features before designing individual
  traversal challenges.
- **Create a sense of place.** Every area should have a recognizable
  geographical and environmental identity.
- **Maintain spatial coherence.** The world should feel like one
  continuous landscape, not a collection of disconnected levels.
- **Design natural environments that afford platforming.** Do not
  build obstacle courses and merely decorate them to resemble nature.
- **Respect environmental causality.** Fallen trees, eroded banks,
  broken bridges, and scattered rocks should have believable reasons
  for being there.
- **Embrace environmental contrast.** Alternate between dense
  woodland, expansive vistas, rocky terrain, open meadows, and
  other distinctive environments.
- **Make the mountain a recurring presence.** Reveal, conceal,
  and reintroduce it throughout the journey.

## Level Layout

- **Landmarks before paths.** Establish meaningful destinations
  and geographical features before connecting them.
- **Author sightlines deliberately.** Decide what the player can
  see, from where, and when.
- **Look forward and backward.** Reveal places the player might
  visit and allow them to recognize places they have already been.
- **Make visible destinations reachable.** Distant landmarks
  should frequently be real places the player can explore.
- **Follow the terrain.** Trails should respond to natural geography
  rather than impose arbitrary geometry upon it.
- **Provide meaningful route choices.** Alternative routes should
  offer distinct experiences, challenges, or discoveries.
- **Allow routes to reconverge.** Give players freedom within an
  overall journey toward the summit.
- **Use compression and release.** Confined environments focus
  attention, guide movement, and build anticipation. Open
  environments reveal geography and invite exploration.
- **Guide through geography.** Use natural barriers and terrain
  to constrain movement when necessary rather than invisible walls.
- **Give the world room to breathe.** Not every stretch of trail
  needs an obstacle, interaction, or discovery.

## Exploration and Discovery

- **Curiosity over obligation.** Players should explore because
  something interests them, not because a quest tells them to.
- **Reward exploration intrinsically.** Beautiful views,
  interesting locations, conversations, and moments of solitude
  are legitimate rewards.
- **Use discovery to generate further curiosity.** Finding
  something interesting should sometimes reveal something else
  worth investigating.
- **Guide through the world, not the UI.** Use landmarks, trail
  signs, smoke, infrastructure, environmental composition,
  and conversations.
- **Keep secrets genuinely discoverable.** Knowledge can help
  players find something, but possessing that knowledge should
  not arbitrarily unlock physical access to it.
- **Respect different discovery orders.** Players should be able
  to encounter places and information in different sequences.
- **Reward geographical understanding.** Allow players to build
  a mental map of the world through their own experiences.
- **Avoid completion anxiety.** No collectible counters,
  undiscovered journal slots, or indicators of missed content.

## Value Chains and Interconnected Systems

- **Favor depth over breadth.** A small number of interconnected
  mechanics is preferable to a large number of isolated ones.
- **Make outputs useful elsewhere.** Information, discoveries,
  and observations should sometimes become inputs to other
  activities.
- **Treat knowledge as a resource.** Learning something can
  change where players go, what they notice, and what they
  can discuss.
- **Connect systems before adding systems.** Look for new
  relationships between existing mechanics before introducing
  new ones.
- **Create value across levels.** A discovery in one area can
  become useful much later in the journey.
- **Allow knowledge to create opportunities, not obligations.**
  Information should expand the player's possibilities without
  imposing tasks.
- **Preserve optionality.** Players should be able to reach
  the summit without discovering every value chain.
- **Consider meaningful applications of knowledge.** Where
  appropriate, allow players to decide how, when, or with whom
  information is shared.
- **Do not force every activity into a value chain.** Some
  activities are valuable simply because they are enjoyable.

### Example: Woodland 1

1. See the radio tower from a scenic overlook.
2. Speak with a hiker who encourages curiosity about the tower.
3. Visit the tower and discover the waterfall visually.
4. Learn from another hiker about a cave behind the waterfall.
5. Explore the cave and discover a hand-drawn map.
6. Apply the knowledge from the map in Woodland 2.

This chain is optional, can be discovered out of order, and
requires no explicit quest or waypoint system.

## Traversal and Platforming

- **Make movement intrinsically enjoyable.** Traversing the
  environment should be satisfying even without external rewards.
- **Teach through the environment.** Introduce mechanics through
  intuitive, low-risk situations.
- **Combine mechanics progressively.** Build complexity through
  familiar mechanics rather than continually introducing new ones.
- **Vary the intensity.** Alternate challenging traversal with
  peaceful walking, exploration, and rest.
- **Make difficulty geographically meaningful.** A difficult
  creek route should feel difficult because of the creek's
  natural characteristics.
- **Keep failure local.** Let Ada leap onto explorable terrain from
  any height. Hazardous water, gorge falls and world boundaries
  return her to nearby safe ground. A failed crossing costs the
  attempt. Returning to camp is a player choice.
- **Make campsites meaningful milestones.** They represent rest,
  safety, progress, and geographical transition.

## Narrative and Characters

- **Keep the story understated.** Ada's journey and relationship
  with the mountain are central.
- **Write like a human.** Favor simple, natural language over
  elaborate or excessively evocative prose.
- **Make characters inhabitants of the world.** NPCs should
  feel like people encountered on a hike, not quest dispensers.
- **Let information emerge naturally.** Conversations can reveal
  useful knowledge without explicitly instructing the player
  what to do.
- **Acknowledge player experiences.** Dialogue should reflect
  relevant places visited and information already acquired.
- **Use environmental storytelling.** Let objects, infrastructure,
  abandoned places, and geographical features suggest history.
- **Leave room for mystery.** Not everything needs an explanation,
  and not every question needs an immediate answer.

## The Journal

- **Make the journal a personal artifact.** It belongs to Ada,
  not to an abstract progression system.
- **Record experiences rather than requirements.** Include
  observations, sketches, maps, and relevant knowledge from
  the journey.
- **Make the journal practically useful.** Players should be
  able to revisit information and apply it during exploration.
- **Encourage interpretation.** Hand-drawn maps should rely on
  recognizable landmarks rather than precise navigation.
- **Let absence remain invisible.** Undiscovered entries should
  simply not exist in the journal.
- **Reflect the player's individual journey.** Different players
  may finish with different journals, without either being
  incomplete.

## Visual and Experiential Design

- **Aim for stylized naturalism.** Believable geography and
  environmental composition matter more than photorealistic
  rendering.
- **Prioritize composition over fidelity.** A thoughtfully
  composed landscape is more valuable than individually
  detailed assets.
- **Avoid procedural uniformity.** Use natural clustering,
  irregularity, variation, and transitions.
- **Design from the player's perspective.** Evaluate environments
  as experienced through movement, not merely from above.
- **Make scenic overlooks intentional.** Each should reveal
  something distinctive, beautiful, or intriguing.
- **Create opportunities for stillness.** Sitting on a bench
  and appreciating a landscape is part of the game, not an
  interruption to it.
- **Maintain a cohesive visual identity.** Individual environments
  can vary dramatically while still belonging to the same world.

## Level Design Workflow

1. Establish the start and end of the level.
2. Identify major environmental features and terrain elevations.
3. Place landmarks and scenic overlooks.
4. Draw intentional sightlines between locations, including
   locations in previous and subsequent levels.
5. Establish the paths connecting the start, end, and landmarks.
6. Identify opportunities for alternative routes and exploration.
7. Design natural traversal challenges within the environment.
8. Establish discoveries, conversations, and value chains.
9. Add environmental detail where relevant.
10. Validate the geography, sightlines, and traversal.
11. Playtest and refine.

Use topographic maps, elevation profiles, and player-perspective
screenshots to validate the spatial design before investing
heavily in environmental detail.

## Scope and Development

- **Keep the game small but rich.** Depth should come from
  relationships between a limited number of well-developed systems.
- **Use correct-by-construction primitives.** Make environmental
  and structural errors difficult to introduce.
- **Validate geography before detailing.** Establish a coherent
  spatial foundation before investing in visual refinement.
- **Playtest experiences, not just functionality.** A technically
  working level is not necessarily an enjoyable one.
- **Iterate rather than regenerate once a foundation works.**
  Preserve successful design decisions and make targeted
  improvements.
- **Prioritize demonstrated problems.** Let actual playtesting
  guide refinement rather than endlessly pursuing hypothetical
  improvements.
- **Ship and carry lessons forward.** Quiet Ascent does not need
  to represent the ultimate expression of my game development
  abilities. The next game can be better.

## Core Guiding Principles

1. **Geography before gameplay.**
   Build believable places that afford interesting traversal.

2. **Landmarks before paths.**
   Design destinations, sightlines, and geographical relationships.

3. **Curiosity before obligation.**
   Give players reasons to explore, not instructions to explore.

4. **Connections before additions.**
   Create depth by making existing mechanics and discoveries
   meaningful to one another.

5. **Experience before fidelity.**
   Prioritize how the world feels to inhabit over how impressive
   it looks in a screenshot.
