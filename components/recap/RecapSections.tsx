import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function RecapSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

export function Song({ title, artist, requesterName }: { title: string; artist: string; requesterName: string | null }) {
  return (
    <div className="min-w-0">
      <p className="font-medium break-words">{title}</p>
      <p className="text-sm break-words text-muted-foreground">
        {artist}
        {requesterName && ` · requested by ${requesterName}`}
      </p>
    </div>
  )
}
