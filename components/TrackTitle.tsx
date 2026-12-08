// Below `sm` the artist gets its own line, so a long title truncates instead of crowding out the row's actions.
export function TrackTitle({ title, artist }: { title: string; artist: string }) {
  return (
    <>
      <p className="truncate text-sm font-medium">
        {title}
        <span className="hidden sm:inline"> — {artist}</span>
      </p>
      <p className="truncate text-xs text-muted-foreground sm:hidden">{artist}</p>
    </>
  )
}
