const playerPrefix = "/rueckmeldung/";

/** The pages of the coach. Any other path shows the responses. */
export const paths = {
  responses: "/",
  strength: "/spieltage",
  meeting: "/treffen",
  setup: "/mannschaft",
  player: (id: number) => `${playerPrefix}${id}`,
  playerIdOf: (path: string): number | undefined => {
    const id = Number(path.slice(playerPrefix.length));
    return path.startsWith(playerPrefix) && id > 0 ? id : undefined;
  },
};
