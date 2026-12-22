export async function fetchOperationPdf(operationId: string, language: 'es' | 'en'): Promise<Blob> {
  const response = await fetch(
    `/api/operations/${encodeURIComponent(operationId)}/pdf?language=${language}`,
  );
  if (!response.ok) throw new Error('OPERATION_PDF_DOWNLOAD_FAILED');
  return response.blob();
}

export async function printOperation(operationId: string, language: 'es' | 'en') {
  const blob = await fetchOperationPdf(operationId, language);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `cryptolio-operation-${operationId}.pdf`;
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
