import { useState } from 'react';

async function readErrorMessage(response, fallback) {
    try {
        const data = await response.json();
        return data.message || data.error || fallback;
    } catch {
        return fallback;
    }
}

const toDateInputValue = (value) => {
    if (!value) return '';
    const text = String(value);
    return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : '';
};

function EditDiaryModal({ diary, userName, onClose, onSuccess }) {
    const [date, setDate] = useState(toDateInputValue(diary.date));
    const [content, setContent] = useState(diary.content ?? '');
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        if (!date) {
            setErrorMessage('상담 날짜를 입력해주세요.');
            return;
        }
        if (!content.trim()) {
            setErrorMessage('상담 내용을 입력해주세요.');
            return;
        }

        setSubmitting(true);
        setErrorMessage('');
        try {
            const response = await fetch('/api/updateNotice', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ seq: diary.seq, date, content: content.trim() }),
            });

            if (!response.ok) {
                throw new Error(await readErrorMessage(response, '상담 내역 수정에 실패했습니다.'));
            }

            onSuccess();
        } catch (error) {
            console.error('상담 내역을 수정하는 중 오류가 발생했습니다:', error);
            setErrorMessage(error.message || '상담 내역 수정에 실패했습니다.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="modal-overlay" style={modalOverlayStyle}>
            <div className="modal-content" style={modalContentStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0 }}>[{userName}] 상담 내역 수정</h3>
                    <button type="button" onClick={onClose} disabled={submitting} style={closeBtnStyle}>✕</button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-group" style={{ marginBottom: '1rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 'bold' }}>날짜</label>
                        <input
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="form-input"
                            style={{ width: '100%', padding: '0.5rem' }}
                            required
                            disabled={submitting}
                        />
                    </div>

                    <div className="form-group" style={{ marginBottom: '1rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 'bold' }}>상담 내용</label>
                        <textarea
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            className="form-input"
                            rows={5}
                            style={{ width: '100%', padding: '0.5rem', resize: 'vertical' }}
                            required
                            disabled={submitting}
                        />
                    </div>

                    {errorMessage && (
                        <p style={{ color: '#EF4444', fontSize: 'var(--font-sm)', margin: '0 0 0.8rem' }}>
                            {errorMessage}
                        </p>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                        <button type="button" className="btn-set btn-inline" onClick={onClose} disabled={submitting} style={{ background: '#ccc', color: '#333' }}>
                            취소
                        </button>
                        <button type="submit" className="btn-set btn-inline" disabled={submitting}>
                            {submitting ? '저장 중...' : '저장'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

const modalOverlayStyle = {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
};

const modalContentStyle = {
    backgroundColor: '#fff',
    padding: '2rem',
    borderRadius: '8px',
    width: '400px',
    maxWidth: '90%',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
};

const closeBtnStyle = {
    background: 'none',
    border: 'none',
    fontSize: '1.2rem',
    cursor: 'pointer',
};

export default EditDiaryModal;
