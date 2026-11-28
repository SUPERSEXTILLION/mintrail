import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { PRESETS, rangeFromQuery, rangeToQuery, saveRange, type Preset, type Range } from "../lib/range";
import { DateRangePopover, SegmentedControl } from "./kit";

const PRESET_OPTS = PRESETS.map((p) => [p, p] as const);

export function useUrlRange(): [Range, (r: Range) => void] {
  const [params, setParams] = useSearchParams();
  const resolved = rangeFromQuery(params.toString());

  useEffect(() => {
    // Persist explicit URL range selections and keep URL in sync with restored saved range
    saveRange(resolved);
    const hasUrlRange = Boolean(params.get("range") || (params.get("from") && params.get("to")));
    if (!hasUrlRange) {
      const next = new URLSearchParams(params);
      new URLSearchParams(rangeToQuery(resolved)).forEach((v, k) => next.set(k, v));
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeToQuery(resolved)]);

  const pick = (r: Range) => {
    saveRange(r);
    const next = new URLSearchParams(params);
    ["range", "from", "to"].forEach((k) => next.delete(k));
    new URLSearchParams(rangeToQuery(r)).forEach((v, k) => next.set(k, v));
    setParams(next);
  };
  return [resolved, pick];
}

export default function RangePicker({
  range,
  onChange,
}: {
  range: Range;
  onChange: (r: Range) => void;
}) {
  const custom = "from" in range;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl
        label="Time range"
        options={PRESET_OPTS}
        value={(custom ? "" : range.preset) as Preset | ""}
        onChange={(p) => onChange({ preset: p })}
      />
      <DateRangePopover
        active={custom}
        from={custom ? range.from : ""}
        to={custom ? range.to : ""}
        onSelect={(r) => onChange(r)}
      />
    </div>
  );
}
