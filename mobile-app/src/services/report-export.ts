import { Share } from "react-native";

function sanitizeSlug(slug: string): string {
  const cleaned = slug
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || "report";
}

export async function exportReportAsCsv(
  csvContent: string,
  filenameSlug: string,
): Promise<{ mode: "file" | "share-text" }> {
  const safeSlug = sanitizeSlug(filenameSlug);
  try {
    const { File, Paths } = await import("expo-file-system");
    const Sharing = await import("expo-sharing");
    if (await Sharing.isAvailableAsync()) {
      const file = new File(Paths.cache, `house-of-munch-${safeSlug}.csv`);
      file.create({ overwrite: true });
      file.write(csvContent);
      await Sharing.shareAsync(file.uri, {
        mimeType: "text/csv",
        dialogTitle: "Export Business Report (CSV)",
        UTI: "public.comma-separated-values-text",
      });
      return { mode: "file" };
    }
  } catch {
    // Fallback to plain-text Share sheet if native FileSystem/Sharing module is not in the current dev-client APK.
  }

  await Share.share({
    title: `House Of Munch Report (${safeSlug})`,
    message: csvContent,
  });
  return { mode: "share-text" };
}

export async function exportReportAsPdf(
  htmlContent: string,
  filenameSlug: string,
): Promise<void> {
  const safeSlug = sanitizeSlug(filenameSlug);
  const Print = await import("expo-print");
  const Sharing = await import("expo-sharing");
  const { uri } = await Print.printToFileAsync({ html: htmlContent });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: "application/pdf",
      dialogTitle: `House Of Munch Report (${safeSlug})`,
      UTI: "com.adobe.pdf",
    });
    return;
  }
  await Share.share({
    title: `House Of Munch Report (${safeSlug})`,
    url: uri,
  });
}
