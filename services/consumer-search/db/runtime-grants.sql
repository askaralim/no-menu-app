-- Execute as schema owner after creating search_api/search_worker LOGIN roles.
-- Passwords and connection strings must remain outside source control.
GRANT USAGE ON SCHEMA search TO search_api, search_worker;
GRANT SELECT ON search.schema_migrations TO search_api, search_worker;
GRANT SELECT ON search.sync_state, search.cities, search.bars, search.breweries, search.items, search.styles TO search_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON search.sync_state, search.cities, search.bars, search.breweries, search.items, search.styles TO search_worker;
