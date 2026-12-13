// Creator approvals are per dimension. Directory membership and Academy eligibility are separate.
export const dimensions = {
  on_the_go: {
    label:'On The Go', world:'On The Go Dash', room:'on-the-go-dash',
    art:'/images/travel-city.png.jpeg', description:'Find local services, manage deliveries and switch to provider mode.',
  },
  dash_businesses: {
    label:'Dash Businesses', world:'Businesses', room:'businesses',
    art:'/images/districts/creator.webp', description:'Register an organization, manage your team and check seller orders.',
  },
  private_world: {
    label:'Private World', world:'Private Worlds', room:'private-worlds',
    art:'/images/districts/meta-hero.webp', description:'Visit Meta, open Rich-DM and set up an invitation-only Live room.',
  },
  movies: {
    label:'Movies', world:'Global Entertainment', room:'movie-room',
    art:'/images/districts/watch.webp', description:'Watch films, discover streaming services and prepare a premiere.',
  },
} as const;
export type DimensionKey = keyof typeof dimensions;
export const dimensionKeys = Object.keys(dimensions) as DimensionKey[];
export const creatorPath = (key:DimensionKey) => '/creator-dimensions.html?dimension='+key;
export const entryPath = (key:DimensionKey) => creatorPath(key)+'&mode=enter';
export const worldPath = (key:DimensionKey) => '/rb-secret-door.html?room='+dimensions[key].room;
