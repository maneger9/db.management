import { useRef, useState } from 'react';
import { PATH_OPTIONS, STATUS_OPTIONS } from '../constants/options';

const EDIT_PATH_OPTIONS = PATH_OPTIONS.filter((item) => item.value);
const EDIT_STATUS_OPTIONS = STATUS_OPTIONS.filter((item) => item.value);

const toDateInputValue = (value) => {
    if (!value) return '';
    const text = String(value);
    return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : '';
};

function formatPhone(raw) {
    const value = String(raw ?? '').replace(/\D/g, '').slice(0, 11);
    if (value.length < 4) return value;
    if (value.length < 8) return `${value.slice(0, 3)}-${value.slice(3)}`;
    return `${value.slice(0, 3)}-${value.slice(3, 7)}-${value.slice(7, 11)}`;
}

async function readErrorMessage(response, fallback) {
    try {
        const data = await response.json();
        return data.message || data.error || fallback;
    } catch {
        return fallback;
    }
}

function EditUserModal({ user, onClose, onSuccess }) {
    const phoneInputRef = useRef(null);
    const [formData, setFormData] = useState({
        name: user.name ?? '',
        phone: formatPhone(user.phone),
        inflowDate: toDateInputValue(user.intoDate),
        path: user.path ?? '',
        carModel: user.carModel ?? '',
        status: user.status ?? '',
    });
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handlePhoneChange = (e) => {
        setFormData((prev) => ({ ...prev, phone: formatPhone(e.target.value) }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        if (!formData.name.trim() || !formData.phone) {
            setErrorMessage('이름과 연락처는 필수 입력 항목입니다.');
            return;
        }

        const cleanPhone = formData.phone.replace(/\D/g, '');
        if (cleanPhone.length < 9 || cleanPhone.length > 11) {
            setErrorMessage('전화번호는 9~11자리여야 합니다.');
            phoneInputRef.current?.focus();
            return;
        }

        setSubmitting(true);
        setErrorMessage('');
        try {
            const response = await fetch('/api/updateUser', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...formData, name: formData.name.trim(), seq: user.seq }),
            });

            if (!response.ok) {
                throw new Error(await readErrorMessage(response, '사용자 수정에 실패했습니다.'));
            }

            onSuccess();
        } catch (error) {
            console.error('사용자를 수정하는 중 오류가 발생했습니다:', error);
            setErrorMessage(error.message || '사용자 수정에 실패했습니다.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="modal-overlay" style={modalOverlayStyle}>
            <div className="modal-content" style={modalContentStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0 }}>사용자 수정</h3>
                    <button type="button" onClick={onClose} disabled={submitting} style={closeBtnStyle}>✕</button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-group" style={{ marginBottom: '0.8rem' }}>
                        <label>이름</label>
                        <input
                            type="text"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            className="form-input"
                            required
                            disabled={submitting}
                        />
                    </div>

                    <div className="form-group" style={{ marginBottom: '0.8rem' }}>
                        <label>연락처</label>
                        <input
                            type="tel"
                            name="phone"
                            ref={phoneInputRef}
                            placeholder="010-0000-0000"
                            value={formData.phone}
                            onChange={handlePhoneChange}
                            className="form-input"
                            required
                            disabled={submitting}
                        />
                    </div>

                    <div className="form-group" style={{ marginBottom: '0.8rem' }}>
                        <label>유입일</label>
                        <input
                            type="date"
                            name="inflowDate"
                            value={formData.inflowDate}
                            onChange={handleChange}
                            className="form-input"
                            disabled={submitting}
                        />
                    </div>

                    <div className="form-group" style={{ marginBottom: '0.8rem' }}>
                        <label>유입경로</label>
                        <select
                            name="path"
                            value={formData.path}
                            onChange={handleChange}
                            className="form-select"
                            disabled={submitting}
                        >
                            {formData.path === '' && <option value="">선택</option>}
                            {formData.path !== '' && !EDIT_PATH_OPTIONS.some((item) => item.value === formData.path) && (
                                <option value={formData.path}>{formData.path}</option>
                            )}
                            {EDIT_PATH_OPTIONS.map((item) => (
                                <option key={item.value} value={item.value}>{item.label}</option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group" style={{ marginBottom: '0.8rem' }}>
                        <label>문의차량</label>
                        <input
                            type="text"
                            name="carModel"
                            value={formData.carModel}
                            onChange={handleChange}
                            className="form-input"
                            disabled={submitting}
                        />
                    </div>

                    <div className="form-group" style={{ marginBottom: '1rem' }}>
                        <label>상태</label>
                        <select
                            name="status"
                            value={formData.status}
                            onChange={handleChange}
                            className="form-select"
                            disabled={submitting}
                        >
                            {formData.status === '' && <option value="">선택</option>}
                            {formData.status !== '' && !EDIT_STATUS_OPTIONS.some((item) => item.value === formData.status) && (
                                <option value={formData.status}>{formData.status}</option>
                            )}
                            {EDIT_STATUS_OPTIONS.map((item) => (
                                <option key={item.value} value={item.value}>{item.label}</option>
                            ))}
                        </select>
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
    padding: '1.5rem',
    borderRadius: '8px',
    width: '420px',
    maxWidth: '90%',
    maxHeight: '90vh',
    overflowY: 'auto',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
};

const closeBtnStyle = {
    background: 'none',
    border: 'none',
    fontSize: '1.2rem',
    cursor: 'pointer',
};

export default EditUserModal;
