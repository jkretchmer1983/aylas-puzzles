import { QueryClient } from "@tanstack/react-query";
import { createRouter, defaultParseSearch, defaultStringifySearch } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { routerShouldRestoreScroll } from "./lib/scroll-ownership";
import { keepRawLevelKeys, stringifyRawLevelKeys } from "./lib/levels";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    // Never re-applied over the visitor's own scroll after hydration or over the menu's one-time return restore.
    scrollRestoration: ({ location }) => routerShouldRestoreScroll(location.pathname),
    defaultPreloadStaleTime: 0,
    // difficulty/level reach validateSearch as raw text so "5.0", "1e1" or a repeated key are rejected, not coerced.
    parseSearch: keepRawLevelKeys(defaultParseSearch),
    stringifySearch: stringifyRawLevelKeys(defaultStringifySearch),
  });

  return router;
};
