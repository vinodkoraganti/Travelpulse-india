from app.analytics.formulas import classify_trend, price_index, validate_fare, variation_percentage


def test_index_example():
    result = price_index(5000, 4000)
    assert result["index_value"] == 125
    assert result["variation_percentage"] == 25
    assert result["status"] == "ok"
    assert classify_trend(result["variation_percentage"]) == "Rising"


def test_variation_percentage():
    assert variation_percentage(5000, 4000) == 25


def test_division_by_zero():
    result = price_index(100, 0)
    assert result["status"] == "division_by_zero"
    assert result["index_value"] is None
    assert variation_percentage(100, 0) is None


def test_empty_and_missing_baseline():
    assert price_index(None, 4000)["status"] == "empty_data"
    assert price_index(5000, None)["status"] == "missing_baseline"


def test_invalid_fare():
    for value in (-1, float("nan"), "5000", True):
        try:
            validate_fare(value)
        except ValueError:
            continue
        raise AssertionError(value)
