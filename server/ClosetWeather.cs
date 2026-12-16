using System.Globalization;
using System.Text.Json;

static class ClosetWeather
{
    // One city lookup supports current conditions and the date-specific planner.
    // Only the city and the rounded coordinates of the public result go upstream.
    private const string Geo = "https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=";
    private const string Forecast = "https://api.open-meteo.com/v1/forecast";
    private static string Condition(int code) => code switch {
        0 => "Sunny", 1 or 2 => "Partly cloudy", <= 48 => "Cloudy",
        >= 71 and <= 77 or 85 or 86 => "Snowy", _ => "Rainy"
    };

    private record Report(string City, string Condition, int Temp);

    public static async Task<IResult> Query(HttpClient http, string city, bool daily, CancellationToken stop)
    {
        if (string.IsNullOrWhiteSpace(city) || city.Length > 100) return Results.BadRequest();
        try {
            var geo = await http.GetFromJsonAsync<JsonElement>(Geo + Uri.EscapeDataString(city.Trim()), stop);
            if (!geo.TryGetProperty("results", out var rows) || rows.GetArrayLength() == 0) return Results.NotFound();
            var place = rows[0];
            var name = place.GetProperty("name").GetString() ?? city.Trim();
            var lat = place.GetProperty("latitude").GetDouble();
            var lon = place.GetProperty("longitude").GetDouble();
            var url = FormattableString.Invariant($"{Forecast}?latitude={lat:F3}&longitude={lon:F3}") +
                (daily ? "&timezone=auto&forecast_days=14&daily=weather_code,temperature_2m_max"
                       : "&current=temperature_2m,weather_code");
            var response = await http.GetFromJsonAsync<JsonElement>(url, stop);
            if (!daily) {
                var current = response.GetProperty("current");
                var code = current.GetProperty("weather_code").GetInt32();
                return Results.Ok(new Report(name, Condition(code),
                    (int)Math.Round(current.GetProperty("temperature_2m").GetDouble())));
            }
            // Keep the destination's date string intact across time zones and DST.
            var week = response.GetProperty("daily");
            var dates = week.GetProperty("time");
            var highs = week.GetProperty("temperature_2m_max");
            var codes = week.GetProperty("weather_code");
            var count = Math.Min(dates.GetArrayLength(), Math.Min(highs.GetArrayLength(), codes.GetArrayLength()));
            var days = new Dictionary<string, Report>();
            for (var i = 0; i < count; i++) {
                var date = dates[i].GetString();
                if (date == null || !DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture,
                        DateTimeStyles.None, out _) ||
                    highs[i].ValueKind != JsonValueKind.Number || !highs[i].TryGetDouble(out var temp) ||
                    codes[i].ValueKind != JsonValueKind.Number || !codes[i].TryGetInt32(out var code)) continue;
                days[date] = new Report(name, Condition(code), (int)Math.Round(temp));
            }
            return days.Count == 0 ? Results.StatusCode(503) : Results.Ok(days);
        } catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or
                                      KeyNotFoundException or InvalidOperationException or FormatException) {
            return Results.StatusCode(503);
        }
    }
}
