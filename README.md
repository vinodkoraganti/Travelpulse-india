# ✈️ TravelPulse India

### Real-Time Multi-Modal Travel Price Intelligence Platform

> **One Platform. Multiple Travel Modes. Smarter Price Intelligence.**

🌐 **Live Demo:** [https://travelpulse-india-vinod.netlify.app/](https://6b0a784df56ecc8e248176ce--travelpulse-india-vinod.netlify.app/)

---

## 📌 Overview

**TravelPulse India** is a multi-modal travel price intelligence platform designed to collect, analyze, compare, and visualize travel fare data across India.

Travel prices fluctuate based on demand, travel dates, availability, seasonality, and booking conditions. Information is often scattered across multiple platforms, making it difficult for users to understand pricing trends.

TravelPulse India addresses this challenge by bringing travel price data together into a unified analytics platform.

The platform focuses on **data collection, fare normalization, historical tracking, price index calculation, trend analysis, price comparison, and actionable insights**.

Unlike traditional booking platforms, TravelPulse India focuses on travel price analytics and intelligence rather than booking tickets.

---

## 🌐 Live Application

🔗 **Deployed Website:**  
https://travelpulse-india-vinod.netlify.app/

---

## 🎯 Problem Statement

### Real-Time Multi-Modal Travel Price Index for India Using Automated Web Scraping

Travel prices across different transportation modes vary significantly depending on routes, travel dates, demand, and availability.

Currently, travelers and researchers face challenges such as:

- Travel prices scattered across different platforms.
- Difficulty comparing prices across transportation modes.
- Lack of centralized historical fare data.
- Difficulty identifying price fluctuations and trends.
- Limited insights into affordable travel periods.
- Lack of a unified travel price index for analytical purposes.

---

## 💡 Our Solution

TravelPulse India provides a unified platform that transforms raw travel fare data into meaningful price intelligence.

Our system:

1. Collects travel fare data from supported data sources.
2. Normalizes prices and travel information.
3. Stores historical fare observations.
4. Calculates travel price indices.
5. Analyzes price fluctuations and trends.
6. Compares multiple travel modes.
7. Generates analytical insights.
8. Provides interactive dashboards and visualizations.
9. Supports data import and export.

---

## ✨ Key Features

### 📊 Interactive Dashboard
- Overview of travel pricing metrics.
- Average fare information.
- Route statistics.
- Travel mode comparison.
- Price trend visualization.

### 🚌 Multi-Modal Price Comparison
Compare fares across supported transportation modes, including:

- ✈️ Flights
- 🚌 Buses

### 📈 Travel Price Index

Track changes in travel prices using a normalized index.

**Formula:**

\[
\text{Price Index} =
\frac{\text{Current Average Price}}
{\text{Base Average Price}} \times 100
\]

Example:

| Metric | Price |
|---|---:|
| Base Average Fare | ₹4,000 |
| Current Average Fare | ₹5,000 |
| Price Index | 125 |
| Price Change | +25% |

An index value of 125 indicates that the average fare is 25% higher than the selected baseline.

### 📉 Historical Price Trends
- Track fare movements over time.
- Visualize historical pricing patterns.
- Identify price increases and decreases.
- Analyze changes in travel costs.

### 🔍 Route Analysis
- Analyze individual travel routes.
- Compare source and destination cities.
- Examine route-level price patterns.
- Explore different travel modes.

### ⚖️ Price Comparison
Compare prices across different travel modes and routes to understand cost differences.

### 💡 Smart Insights
Generate analytical insights based on observed price patterns, such as:

- Price increases.
- Price decreases.
- Significant fare fluctuations.
- Higher-priced routes.
- Lower-priced travel options.
- Historical trends.

### 📊 Price Volatility Analysis
Understand how frequently and significantly fares fluctuate across routes and travel modes.

### 📥 Data Import & Export
- Import travel price datasets.
- Support structured data such as CSV.
- Export analytical data for further research.
- Enable data-driven decision-making.

### 🔄 Data Refresh
Refresh supported data sources and update the analytics using newly collected or imported data.

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[Travel Data Sources] --> B[Data Collection Layer]
    B --> C[Data Normalization]
    C --> D[Validation & Processing]
    D --> E[Database Storage]
    E --> F[Analytics Engine]
    F --> G[Price Index]
    F --> H[Trend Analysis]
    F --> I[Price Comparison]
    F --> J[Smart Insights]
    G --> K[FastAPI Backend]
    H --> K
    I --> K
    J --> K
    K --> L[React Frontend]
    L --> M[Interactive Dashboard]
```

---

## 🛠️ Technology Stack

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- Recharts

### Backend
- Python
- FastAPI
- Pydantic
- REST API

### Data Processing
- Python
- Pandas / data processing utilities
- Requests
- BeautifulSoup
- Playwright (where permitted and applicable)

### Database
- SQLite (current local development implementation)
- PostgreSQL / Supabase (planned scalability options)

### Development Tools
- Git
- GitHub
- VS Code / Antigravity
- Netlify

---

## 📂 Project Structure

```text
travelpulse-india/
│
├── backend/
│   ├── app/
│   │   ├── analytics/
│   │   │   ├── engine.py
│   │   │   └── formulas.py
│   │   │
│   │   ├── api/
│   │   │   └── router.py
│   │   │
│   │   ├── collectors/
│   │   │   ├── api_collector.py
│   │   │   ├── bus_collector.py
│   │   │   ├── csv_importer.py
│   │   │   ├── demo_data_generator.py
│   │   │   ├── flight_collector.py
│   │   │   ├── page_collector.py
│   │   │   └── normalize.py
│   │   │
│   │   ├── database/
│   │   │   └── sqlite_store.py
│   │   │
│   │   ├── services/
│   │   │   ├── exports.py
│   │   │   ├── importer.py
│   │   │   ├── insights.py
│   │   │   └── refresh.py
│   │   │
│   │   ├── config.py
│   │   └── main.py
│   │
│   ├── tests/
│   ├── requirements.txt
│   └── pytest.ini
│
├── frontend/
│   ├── public/
│   ├
