-- 旧库迁移：新增按「工具 × 日期」聚合的统计表，服务首页近 7 天热门排序。
-- 用当前 schema/init.sql 新建的库已自带该表，不要执行本脚本。
-- 本脚本幂等（CREATE IF NOT EXISTS），重复执行安全。
CREATE TABLE IF NOT EXISTS tool_daily_stats (
  tool_id   INTEGER NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  stat_date TEXT NOT NULL,
  clicks    INTEGER NOT NULL DEFAULT 0,
  views     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tool_id, stat_date)
);
CREATE INDEX IF NOT EXISTS idx_tds_date ON tool_daily_stats(stat_date);
