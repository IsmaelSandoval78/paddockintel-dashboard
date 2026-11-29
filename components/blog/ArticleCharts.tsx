import GridToFinishChart, { type GridToFinishChartSpec } from '@/components/blog/charts/GridToFinishChart';
import LapPaceHeatmap, { type LapPaceHeatmapSpec } from '@/components/blog/charts/LapPaceHeatmap';
import TyreStrategyChart, { type TyreStrategyChartSpec } from '@/components/blog/charts/TyreStrategyChart';
import TrackDominanceMap, { type TrackDominanceSpec } from '@/components/blog/charts/TrackDominanceMap';
import StrategySankey, { type StrategySankeySpec } from '@/components/blog/charts/StrategySankey';
import LapPositionsChart, { type LapPositionsChartSpec } from '@/components/blog/charts/LapPositionsChart';

// Dispatches on `type` so a new chart form is one more case here and one
// more component under charts/, never a change to the article page
// template itself. See the `charts` column migration
// (supabase/migrations/20260926150000_articles_charts_column.sql) for the
// data-shape rationale — this exists so a Race Report can carry a real
// chart without embedding markup or JS in body_markdown.
export type ChartSpec = GridToFinishChartSpec | LapPaceHeatmapSpec | TyreStrategyChartSpec | TrackDominanceSpec | StrategySankeySpec | LapPositionsChartSpec;

export default function ArticleCharts({ charts }: { charts: ChartSpec[] }) {
  if (!charts || charts.length === 0) return null;

  return (
    <>
      {charts.map((chart, i) => {
        switch (chart.type) {
          case 'grid_to_finish':
            return <GridToFinishChart key={i} spec={chart} />;
          case 'lap_pace_heatmap':
            return <LapPaceHeatmap key={i} spec={chart} />;
          case 'tyre_strategy':
            return <TyreStrategyChart key={i} spec={chart} />;
          case 'track_dominance':
            return <TrackDominanceMap key={i} spec={chart} />;
          case 'strategy_sankey':
            return <StrategySankey key={i} spec={chart} />;
          case 'lap_positions':
            return <LapPositionsChart key={i} spec={chart} />;
          default:
            return null;
        }
      })}
    </>
  );
}
