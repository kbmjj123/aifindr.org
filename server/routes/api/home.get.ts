import { getEnv } from '~/server/utils/env'
import { CATEGORIES } from '~/types/tool'
import type { Tool } from '~/types/tool'
import type { HomeResponse } from '~/types/home'

type ToolRow = Tool & { _tags_json: string }

const TAGS_SQL = `COALESCE((SELECT json_group_array(tt.tag) FROM tool_tags tt WHERE tt.tool_id = t.id), '[]') AS _tags_json`

function parseTools(rows: ToolRow[]): Tool[] {
  return rows.map(({ _tags_json, ...tool }) => ({
    ...tool,
    tags: JSON.parse(_tags_json || '[]') as string[],
  }))
}

export default defineEventHandler(async (event): Promise<HomeResponse> => {
  const { DB } = getEnv(event)

  const [trendingRows, featuredRows, recentRows, countRows] = await Promise.all([
    DB.prepare(
      `WITH trend AS (
         SELECT tool_id, SUM(clicks * 3 + views) AS score
         FROM tool_daily_stats
         WHERE stat_date >= date('now', '-6 days')
         GROUP BY tool_id
       )
       SELECT t.*, ${TAGS_SQL} FROM tools t
       LEFT JOIN trend ON trend.tool_id = t.id
       WHERE t.status = 'active'
       ORDER BY COALESCE(trend.score, 0) DESC, t.click_count DESC
       LIMIT 8`
    ).all<ToolRow>(),
    DB.prepare(
      `SELECT t.*, ${TAGS_SQL} FROM tools t
       WHERE t.status = 'active' AND t.featured = 1
       ORDER BY t.submitted_at DESC LIMIT 6`
    ).all<ToolRow>(),
    DB.prepare(
      `SELECT t.*, ${TAGS_SQL} FROM tools t
       WHERE t.status = 'active'
       ORDER BY t.submitted_at DESC LIMIT 20`
    ).all<ToolRow>(),
    DB.prepare(
      `SELECT category, COUNT(*) AS n FROM tools WHERE status = 'active' GROUP BY category`
    ).all<{ category: string; n: number }>(),
  ])

  const categoryCounts: Record<string, number> = {}
  for (const cat of CATEGORIES) categoryCounts[cat.slug] = 0
  for (const row of countRows.results || []) {
    if (row.category in categoryCounts) categoryCounts[row.category] = row.n
  }

  return {
    trending: parseTools(trendingRows.results || []),
    featured: parseTools(featuredRows.results || []),
    recent: parseTools(recentRows.results || []),
    categoryCounts,
  }
})
