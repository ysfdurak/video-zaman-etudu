using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace VideoZamanEtudu;

/// <summary>
/// Yeni sürüm şeridinin kuralları (arayüzden ve ağdan bağımsız; Checks/ExtraChecks.cs dener). Arayüz: Desktop/Guncelleme.cs.
/// Aynı kurallar ShiftFlow'da shiftflow/ui/guncelleme.py'dedir.
/// </summary>
public static class UpdateRules
{
    /// <summary>İki denetim arası gün. Projeler oturup kör testler bitince 1 yapılacak (karar 24 Aralık 2026).</summary>
    public const int IntervalDays = 7;

    /// <summary>"v2.9.0" → 2.9.0. Tanınmayan metin null: ağdan ne gelirse gelsin şeride yalnız sayı yazılır.</summary>
    public static Version? Parse(string? text)
    {
        var m = Regex.Match((text ?? "").Trim(), @"\Av?([0-9]{1,5})\.([0-9]{1,5})\.([0-9]{1,5})\z");
        return m.Success ? new Version(int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value), int.Parse(m.Groups[3].Value)) : null;
    }

    /// <summary>Kayıt yok, bozuk ya da ileri tarihliyse (bilgisayar saati değişmiş) denetim zamanı gelmiştir.</summary>
    public static bool IsDue(string? last, DateTime now) =>
        !DateTime.TryParse(last, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var t)
        || now - t >= TimeSpan.FromDays(IntervalDays) || now < t;

    /// <summary>GitHub yanıtındaki tag_name; beklenmeyen yanıtta null.</summary>
    public static string? Tag(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            return doc.RootElement.ValueKind == JsonValueKind.Object && doc.RootElement.TryGetProperty("tag_name", out var t)
                && t.ValueKind == JsonValueKind.String ? t.GetString() : null;
        }
        catch (JsonException) { return null; }
    }

    /// <summary>Kurum ayarı guncelleme.json: { "kapali": true }. Bozuk dosya kapalı saymaz.</summary>
    public static bool IsOff(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json.TrimStart('\uFEFF'));
            return doc.RootElement.ValueKind == JsonValueKind.Object && doc.RootElement.TryGetProperty("kapali", out var k) && k.ValueKind == JsonValueKind.True;
        }
        catch (JsonException) { return false; }
    }
}

/// <summary>Kullanıcının seçimi ve son denetim (guncelleme-durum.json). Allowed null: henüz sorulmadı.</summary>
public sealed record UpdateState(bool? Allowed = null, string? Last = null, string? Skipped = null);
