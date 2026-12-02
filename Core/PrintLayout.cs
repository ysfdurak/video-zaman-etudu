namespace VideoZamanEtudu;

/// <summary>
/// Yazdırma (PDF) tablolarında eşit sütun genişliği. WPF FlowDocument tablosunda CellSpacing hücrelerin
/// arasına ve iki kenarına eklenir; sütunlar içerik genişliğini tam paylaşırsa tablo sayfadan taşar ve son
/// sütun kesilir (2 Aralık 2026: "İstatistiksel yeterlilik" kartının sağı PDF'te kesik çıkıyordu).
/// </summary>
public static class PrintLayout
{
    /// <summary>Kenarlık ve yuvarlama için sütun başına bırakılan pay (px).</summary>
    public const double Safety = 2;

    public static double EqualColumn(double content, int columns, double cellSpacing)
    {
        if (columns < 1) throw new ArgumentOutOfRangeException(nameof(columns));
        double w = (content - cellSpacing * (columns + 1)) / columns - Safety;
        return Math.Max(1, w);
    }

    /// <summary>Tablonun sayfaya sığdığı toplam genişlik (doğrulama için).</summary>
    public static double TotalWidth(double column, int columns, double cellSpacing) => column * columns + cellSpacing * (columns + 1);
}
