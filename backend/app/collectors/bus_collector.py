"""Bus collector entry point. Demo mode does not scrape operator sites."""

from app.collectors.page_collector import collect_bus

__all__ = ["collect_bus"]
