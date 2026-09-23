import { Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Props = {
  tip: string | null | undefined;
  visible: boolean;
  onToggle: () => void;
};

export function HintPanel({ tip, visible, onToggle }: Props) {
  if (!tip) return null;

  return (
    <Card className="border-amber-200 bg-amber-50 shadow-none">
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 font-semibold text-amber-950">
            <Lightbulb className="h-5 w-5 text-amber-700" aria-hidden="true" />
            Stuck?
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={onToggle} aria-expanded={visible}>
            {visible ? "Hide hint" : "Show hint"}
          </Button>
        </div>
        {visible ? <p className="text-sm leading-6 text-amber-950">{tip}</p> : null}
      </CardContent>
    </Card>
  );
}
