import { Link } from "react-router-dom";
import { Gamepad2 } from "lucide-react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import { getGameTagline } from "@/games/registry";
import { getGameLandingPath } from "@mygamingassistant/api-client/utils/getGameLandingPath";
import { useGetGamesQuery } from "@mygamingassistant/api-client/store/gamesApi";

/**
 * Landing page — shows all available games as a selection grid. Also the
 * Discord Activity's landing (the game picker) inside DiscordActivityShell.
 * Each card links through the game registry: lineup games go to their map
 * grid, companion games (WoW Forever) to their own landing page.
 */
export default function GameGrid() {
  const { data: games, isLoading, isError, isFetching, refetch } = useGetGamesQuery();

  if (isLoading) {
    return (
      <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
        <h1 className="text-2xl font-semibold">Games</h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-32 rounded-xl bg-muted animate-pulse"
              aria-hidden
            />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !games) {
    return (
      <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
        <h1 className="text-2xl font-semibold">Games</h1>
        <LoadErrorRetry message="Couldn't load the games." retrying={isFetching} onRetry={refetch} />
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
        <h1 className="text-2xl font-semibold">Games</h1>
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Gamepad2 className="h-12 w-12 text-muted-foreground mb-4" />
          <p className="text-muted-foreground">No games loaded yet.</p>
          <p className="text-xs text-muted-foreground mt-1">
            Run <code className="font-mono">python -m app.cli load-fixtures</code> to seed game data.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
      <h1 className="text-2xl font-semibold">Games</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {games.map((game) => (
          <Link
            key={game.id}
            to={getGameLandingPath(game)}
            className="group flex flex-col items-center justify-center min-h-32 rounded-xl border bg-card hover:bg-muted/40 transition-colors p-6 gap-3"
          >
            <Gamepad2 className="h-8 w-8 text-primary group-hover:scale-110 transition-transform" />
            <span className="text-base font-semibold text-center">{game.name}</span>
            <span className="text-xs text-muted-foreground text-center">{getGameTagline(game)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
