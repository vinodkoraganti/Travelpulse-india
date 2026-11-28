"""Flight collector entry point. Demo mode does not scrape airline sites."""

from app.collectors.page_collector import collect_flight

__all__ = ["collect_flight"]
