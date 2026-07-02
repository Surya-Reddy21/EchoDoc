import { useState, useRef } from 'react';
import styles from './FileUpload.module.css';

export default function FileUpload() {
  const [status, setStatus] = useState(null); // null | 'uploading' | 'success' | 'error'
  const [message, setMessage] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef(null);

  const handleFile = (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setStatus('error');
      setMessage('Only PDF files are accepted.');
      return;
    }
    setSelectedFile(file);
    setStatus(null);
    setMessage('');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    handleFile(e.dataTransfer.files[0]);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setStatus('uploading');
    setMessage('');

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await fetch('/upload', { method: 'POST', body: formData });
      const data = await res.json();

      if (!res.ok) {
        setStatus('error');
        setMessage(data.error || 'Upload failed.');
      } else {
        setStatus('success');
        setMessage(`✓ ${data.message} (${data.chunksStored} chunks stored)`);
        setSelectedFile(null);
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
        className={`${styles.dropZone} ${isDragOver ? styles.dragOver : ''} ${selectedFile ? styles.hasFile : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
        aria-label="Click or drag a PDF to upload"
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          className={styles.hiddenInput}
          onChange={(e) => handleFile(e.target.files[0])}
        />
        {selectedFile ? (
          <>
            <span className={styles.fileIcon}>📄</span>
            <span className={styles.fileName}>{selectedFile.name}</span>
            <span className={styles.fileSize}>
              {(selectedFile.size / 1024).toFixed(1)} KB
            </span>
          </>
        ) : (
          <>
            <span className={styles.uploadIcon}>⬆</span>
            <span className={styles.dropText}>Click or drag a PDF here</span>
          </>
        )}
      </div>

      {/* Upload button */}
      <button
        className={styles.uploadBtn}
        onClick={handleUpload}
        disabled={!selectedFile || status === 'uploading'}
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
