import { useState, useRef } from 'react';
import styles from './FileUpload.module.css';

export default function FileUpload() {
  const [status, setStatus] = useState(null); // null | 'uploading' | 'success' | 'error'
  const [message, setMessage] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef(null);

  const handleFiles = (files) => {
    const fileList = Array.from(files || []);
    if (fileList.length === 0) return;

    const invalidFiles = fileList.filter((file) => file.type !== 'application/pdf');
    if (invalidFiles.length > 0) {
      setStatus('error');
      setMessage('Only PDF files are accepted.');
      return;
    }

    setSelectedFiles(fileList);
    setStatus(null);
    setMessage('');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) return;

    setStatus('uploading');
    setMessage('');

    const formData = new FormData();
    selectedFiles.forEach((file) => formData.append('files', file));

    try {
      const res = await fetch('/upload', { method: 'POST', body: formData });
      const data = await res.json();

      if (!res.ok) {
        setStatus('error');
        setMessage(data.error || 'Upload failed.');
      } else {
        setStatus('success');
        setMessage(`✓ ${data.message} (${data.chunksStored} chunks stored)`);
        setSelectedFiles([]);
      }
    } catch {
      setStatus('error');
      setMessage('Network error — is the backend running?');
    }
  };

  return (
    <div className={styles.container}>
      <h3 className={styles.heading}>Upload Document</h3>

      {/* Drop zone */}
      <div
        className={`${styles.dropZone} ${isDragOver ? styles.dragOver : ''} ${selectedFiles.length > 0 ? styles.hasFile : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
        aria-label="Click or drag one or more PDFs to upload"
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          multiple
          className={styles.hiddenInput}
          onChange={(e) => handleFiles(e.target.files)}
        />
        {selectedFiles.length > 0 ? (
          <>
            <span className={styles.fileIcon}>📄</span>
            <span className={styles.fileName}>
              {selectedFiles.length === 1 ? selectedFiles[0].name : `${selectedFiles.length} PDFs selected`}
            </span>
            {selectedFiles.length === 1 && (
              <span className={styles.fileSize}>
                {(selectedFiles[0].size / 1024).toFixed(1)} KB
              </span>
            )}
          </>
        ) : (
          <>
            <span className={styles.uploadIcon}>⬆</span>
            <span className={styles.dropText}>Click or drag PDFs here</span>
          </>
        )}
      </div>

      {/* Upload button */}
      <button
        className={styles.uploadBtn}
        onClick={handleUpload}
        disabled={selectedFiles.length === 0 || status === 'uploading'}
        aria-busy={status === 'uploading'}
      >
        {status === 'uploading' ? (
          <><span className={styles.spinner} aria-hidden="true" /> Processing…</>
        ) : (
          'Upload & Process'
        )}
      </button>

      {/* Status message */}
      {message && (
        <p className={`${styles.statusMsg} ${styles[status]}`} role="status">
          {message}
        </p>
      )}
    </div>
  );
}
