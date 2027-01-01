export const playerLinkPath = "/termine";

/** The token follows "#", because browsers never send that part to a server
 * and it therefore appears in no log. */
export const playerLink = (token: string) =>
  `${window.location.origin}${playerLinkPath}#${token}`;
