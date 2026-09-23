import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { percent } from "@/lib/utils";

export function ProgressCard({ title, value, helper }: { title: string; value: number; helper?: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold">{percent(value)}</div>
        <div className="mt-3 h-2 rounded-full bg-muted" aria-hidden="true">
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(value, 100)}%` }} />
        </div>
        {helper ? <p className="mt-3 text-sm text-muted-foreground">{helper}</p> : null}
      </CardContent>
    </Card>
  );
}
