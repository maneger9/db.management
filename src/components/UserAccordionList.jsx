import React, { useState, useEffect, useCallback, useRef } from 'react';
import RegisterUser from './RegisterUser';
import AddDiaryModal from './AddDiaryModal';
import EditUserModal from './EditUserModal';
import EditDiaryModal from './EditDiaryModal';
import { PATH_OPTIONS, STATUS_OPTIONS } from '../constants/options.js';

const stopRowToggle = (event) => {
    event.stopPropagation();
};

async function readErrorMessage(response, fallback) {
    try {
        const data = await response.json();
        return data.message || data.error || fallback;
    } catch {
        return fallback;
    }
}

const INITIAL_USER_FILTERS = {
    name: '',
    path: '',
    status: '',
};

const INITIAL_DIARY_FILTERS = {
    startDate: '',
    endDate: '',
    content: '',
};

const getOptionLabel = (options, value) => {
    if (value === null || value === undefined || value === '') return '-';
    const found = options.find((item) => item.value === value);
    return found ? found.label : value;
};

function UserAccordionList() {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [userFilters, setUserFilters] = useState(INITIAL_USER_FILTERS);
    const [expandedUser, setExpandedUser] = useState(null);

    const [diaries, setDiaries] = useState([]);
    const [diaryLoading, setDiaryLoading] = useState(false);
    const [diaryFilters, setDiaryFilters] = useState(INITIAL_DIARY_FILTERS);

    const [isRegisterOpen, setIsRegisterOpen] = useState(false);
    const [isDiaryModalOpen, setIsDiaryModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [editingDiary, setEditingDiary] = useState(null);
    const [deletingUserSeq, setDeletingUserSeq] = useState(null);
    const [deletingDiarySeq, setDeletingDiarySeq] = useState(null);
    const deleteLockRef = useRef(false);

    const handleUserFilterChange = useCallback((field, value) => {
        setUserFilters((prev) => ({ ...prev, [field]: value }));
    }, []);

    const handleDiaryFilterChange = useCallback((field, value) => {
        setDiaryFilters((prev) => ({ ...prev, [field]: value }));
    }, []);

    const fetchUserData = useCallback(async (signal) => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (userFilters.name) params.append('name', userFilters.name);
            if (userFilters.path) params.append('path', userFilters.path);
            if (userFilters.status) params.append('status', userFilters.status);

            const response = await fetch(`/api/users?${params.toString()}`, { signal });
            const result = await response.json();
            const list = Array.isArray(result) ? result : [];

            setUsers(list);
            setExpandedUser((prev) => {
                if (!prev) return null;
                return list.find((user) => user.seq === prev.seq) ?? null;
            });
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('사용자 목록을 불러오는 중 오류가 발생했습니다:', error);
            }
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    }, [userFilters]);

    const fetchDiaryList = useCallback(async (seq, signal) => {
        const userSeq = Number(seq);
        if (!Number.isFinite(userSeq)) {
            setDiaries([]);
            return;
        }

        setDiaryLoading(true);
        try {
            const params = new URLSearchParams();
            params.append('seq', userSeq);
            if (diaryFilters.startDate) params.append('startDate', diaryFilters.startDate);
            if (diaryFilters.endDate) params.append('endDate', diaryFilters.endDate);
            if (diaryFilters.content) params.append('content', diaryFilters.content);

            const response = await fetch(`/api/noteList?${params.toString()}`, { signal });
            const result = await response.json();
            setDiaries(Array.isArray(result) ? result : []);
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('상담 내역을 불러오는 중 오류가 발생했습니다:', error);
                setDiaries([]);
            }
        } finally {
            if (!signal?.aborted) setDiaryLoading(false);
        }
    }, [diaryFilters]);

    useEffect(() => {
        if (isRegisterOpen) return;
        const controller = new AbortController();
        fetchUserData(controller.signal);
        return () => controller.abort();
    }, [fetchUserData, isRegisterOpen]);

    useEffect(() => {
        if (!expandedUser?.seq) {
            setDiaries([]);
            return;
        }
        const controller = new AbortController();
        fetchDiaryList(Number(expandedUser.seq), controller.signal);
        return () => controller.abort();
    }, [expandedUser?.seq, diaryFilters, fetchDiaryList]);

    const handleToggleUser = (user) => {
        if (expandedUser?.seq === user.seq) {
            setExpandedUser(null);
            return;
        }
        setDiaryFilters(INITIAL_DIARY_FILTERS);
        setDiaries([]);
        setExpandedUser(user);
    };

    const handleDiaryAddSuccess = async () => {
        setIsDiaryModalOpen(false);
        if (expandedUser?.seq) {
            const controller = new AbortController();
            await fetchDiaryList(Number(expandedUser.seq), controller.signal);
        }
    };

    const handleUserEditSuccess = async () => {
        setEditingUser(null);
        const controller = new AbortController();
        await fetchUserData(controller.signal);
    };

    const handleDiaryEditSuccess = async () => {
        setEditingDiary(null);
        if (expandedUser?.seq) {
            const controller = new AbortController();
            await fetchDiaryList(Number(expandedUser.seq), controller.signal);
        }
    };

    const handleDeleteUser = async (user) => {
        if (deleteLockRef.current || deletingUserSeq !== null) return;

        const confirmed = window.confirm(
            `${user.name} 사용자를 삭제하시겠습니까?\n이 사용자와 연결된 상담 내역도 함께 삭제되며, 목록에서 더 이상 보이지 않습니다.`
        );
        if (!confirmed) return;

        deleteLockRef.current = true;
        setDeletingUserSeq(user.seq);
        try {
            const response = await fetch('/api/deleteUser', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ seq: user.seq }),
            });
            if (!response.ok) {
                throw new Error(await readErrorMessage(response, '사용자 삭제에 실패했습니다.'));
            }

            setExpandedUser(null);
            setDiaries([]);
            const controller = new AbortController();
            await fetchUserData(controller.signal);
        } catch (error) {
            console.error('사용자를 삭제하는 중 오류가 발생했습니다:', error);
            alert(error.message || '사용자 삭제에 실패했습니다.');
        } finally {
            deleteLockRef.current = false;
            setDeletingUserSeq(null);
        }
    };

    const handleDeleteDiary = async (diary) => {
        if (deleteLockRef.current || deletingDiarySeq !== null || !expandedUser?.seq) return;

        const confirmed = window.confirm('이 상담 내역을 삭제하시겠습니까?\n삭제한 내역은 목록에서 제외됩니다.');
        if (!confirmed) return;

        deleteLockRef.current = true;
        setDeletingDiarySeq(diary.seq);
        try {
            const response = await fetch('/api/deleteNotice', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ seq: diary.seq }),
            });
            if (!response.ok) {
                throw new Error(await readErrorMessage(response, '상담 내역 삭제에 실패했습니다.'));
            }

            const controller = new AbortController();
            await fetchDiaryList(Number(expandedUser.seq), controller.signal);
        } catch (error) {
            console.error('상담 내역을 삭제하는 중 오류가 발생했습니다:', error);
            alert(error.message || '상담 내역 삭제에 실패했습니다.');
        } finally {
            deleteLockRef.current = false;
            setDeletingDiarySeq(null);
        }
    };

    if (isRegisterOpen) {
        return (
            <RegisterUser
                onCancel={() => setIsRegisterOpen(false)}
                onSuccess={() => setIsRegisterOpen(false)}
            />
        );
    }

    return (
        <div>
            <UserSearchSection
                filters={userFilters}
                onFilterChange={handleUserFilterChange}
                onOpenRegister={() => setIsRegisterOpen(true)}
            />

            <AccordionUserList
                users={users}
                loading={loading}
                expandedUser={expandedUser}
                onToggleUser={handleToggleUser}
                diaries={diaries}
                diaryLoading={diaryLoading}
                diaryFilters={diaryFilters}
                onDiaryFilterChange={handleDiaryFilterChange}
                onOpenDiaryModal={() => setIsDiaryModalOpen(true)}
                onEditUser={setEditingUser}
                onDeleteUser={handleDeleteUser}
                onEditDiary={setEditingDiary}
                onDeleteDiary={handleDeleteDiary}
                deletingUserSeq={deletingUserSeq}
                deletingDiarySeq={deletingDiarySeq}
            />

            {isDiaryModalOpen && expandedUser && (
                <AddDiaryModal
                    userSeq={Number(expandedUser.seq)}
                    userName={expandedUser.name}
                    onClose={() => setIsDiaryModalOpen(false)}
                    onSuccess={handleDiaryAddSuccess}
                />
            )}

            {editingUser && (
                <EditUserModal
                    user={editingUser}
                    onClose={() => setEditingUser(null)}
                    onSuccess={handleUserEditSuccess}
                />
            )}

            {editingDiary && expandedUser && (
                <EditDiaryModal
                    diary={editingDiary}
                    userName={expandedUser.name}
                    onClose={() => setEditingDiary(null)}
                    onSuccess={handleDiaryEditSuccess}
                />
            )}
        </div>
    );
}

function UserSearchSection({ filters, onFilterChange, onOpenRegister }) {
    return (
        <div className="diary-card search-box-top">
            <div className="search-grid-top">
                <div className="form-group">
                    <label>이름</label>
                    <input
                        type="text"
                        placeholder="이름 입력"
                        value={filters.name}
                        onChange={(e) => onFilterChange('name', e.target.value)}
                        className="form-input"
                    />
                </div>

                <div className="form-group">
                    <label>경로</label>
                    <select
                        value={filters.path}
                        onChange={(e) => onFilterChange('path', e.target.value)}
                        className="form-select"
                    >
                        {PATH_OPTIONS.map(({ value, label }) => (
                            <option key={value || 'all-path'} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="form-group">
                    <label>상태</label>
                    <select
                        value={filters.status}
                        onChange={(e) => onFilterChange('status', e.target.value)}
                        className="form-select"
                    >
                        {STATUS_OPTIONS.map(({ value, label }) => (
                            <option key={value || 'all-status'} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="button-wrapper search-register-action">
                    <button type="button" className="btn-set" onClick={onOpenRegister}>
                        DB 등록
                    </button>
                </div>
            </div>
        </div>
    );
}

function AccordionUserList({
    users,
    loading,
    expandedUser,
    onToggleUser,
    diaries,
    diaryLoading,
    diaryFilters,
    onDiaryFilterChange,
    onOpenDiaryModal,
    onEditUser,
    onDeleteUser,
    onEditDiary,
    onDeleteDiary,
    deletingUserSeq,
    deletingDiarySeq,
}) {
    return (
        <div className="diary-card accordion-list-card">
            {loading && users.length === 0 ? (
                <div className="empty-message">불러오는 중...</div>
            ) : users.length > 0 ? (
                <div className="accordion-list">
                    {users.map((user) => {
                        const isOpen = expandedUser?.seq === user.seq;
                        return (
                            <section key={user.seq} className={`accordion-row ${isOpen ? 'open' : ''}`}>
                                <div
                                    className="accordion-row-header"
                                    role="button"
                                    tabIndex={0}
                                    aria-expanded={isOpen}
                                    onClick={() => onToggleUser(user)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            onToggleUser(user);
                                        }
                                    }}
                                >
                                    <span className="accordion-name">{user.name}</span>
                                    <span className="accordion-status">
                                        {getOptionLabel(STATUS_OPTIONS, user.status)}
                                    </span>
                                    <span className="accordion-path">
                                        {getOptionLabel(PATH_OPTIONS, user.path)}
                                    </span>
                                    <a
                                        href={`tel:${user.phone}`}
                                        className="accordion-phone"
                                        onClick={stopRowToggle}
                                        onKeyDown={stopRowToggle}
                                    >
                                        {user.phone}
                                    </a>
                                    <div className="accordion-actions" onClick={stopRowToggle} onKeyDown={stopRowToggle}>
                                        <button
                                            type="button"
                                            className="btn-set btn-inline"
                                            disabled={deletingUserSeq !== null}
                                            onClick={() => onEditUser(user)}
                                        >
                                            수정
                                        </button>
                                        <button
                                            type="button"
                                            className="btn-set btn-inline btn-danger"
                                            disabled={deletingUserSeq !== null}
                                            onClick={() => onDeleteUser(user)}
                                        >
                                            {deletingUserSeq === user.seq ? '삭제 중...' : '삭제'}
                                        </button>
                                    </div>
                                    <span className={`accordion-chevron ${isOpen ? 'open' : ''}`} aria-hidden="true" />
                                </div>

                                {isOpen && (
                                    <DiaryPanel
                                        user={user}
                                        diaries={diaries}
                                        diaryLoading={diaryLoading}
                                        filters={diaryFilters}
                                        onFilterChange={onDiaryFilterChange}
                                        onOpenDiaryModal={onOpenDiaryModal}
                                        onEditDiary={onEditDiary}
                                        onDeleteDiary={onDeleteDiary}
                                        deletingDiarySeq={deletingDiarySeq}
                                    />
                                )}
                            </section>
                        );
                    })}
                </div>
            ) : (
                <div className="empty-message">검색 조건에 해당 인물이 없습니다.</div>
            )}
        </div>
    );
}

function DiaryPanel({
    user,
    diaries,
    diaryLoading,
    filters,
    onFilterChange,
    onOpenDiaryModal,
    onEditDiary,
    onDeleteDiary,
    deletingDiarySeq,
}) {
    return (
        <div className="accordion-panel">
            <div className="diary-header-box">
                <h3 className="col_primary" style={{ fontSize: 'var(--font-base)', margin: 0 }}>
                    {user.name} 님 /
                    유입경로: {getOptionLabel(PATH_OPTIONS, user.path)} /
                    상태: {getOptionLabel(STATUS_OPTIONS, user.status)}
                </h3>
                <h3 className="col_accent" style={{ fontSize: 'var(--font-xs)', margin: 0 }}>
                    {diaries.length}건
                </h3>
            </div>

            <div className="button-wrapper">
                <button type="button" className="btn-set" onClick={onOpenDiaryModal}>
                    추가
                </button>
            </div>

            <div className="diary-search-box">
                <div
                    style={{
                        fontSize: 'var(--font-xs)',
                        fontWeight: 'var(--weight-bold)',
                        color: 'var(--color-text-sub)',
                    }}
                >
                    검색
                </div>

                <div className="accordion-diary-filters">
                    <div className="form-group">
                        <label>날짜 범위</label>
                        <div className="diary-date-wrapper">
                            <input
                                type="date"
                                value={filters.startDate}
                                onChange={(e) => onFilterChange('startDate', e.target.value)}
                                className="form-input"
                            />
                            <span>~</span>
                            <input
                                type="date"
                                value={filters.endDate}
                                onChange={(e) => onFilterChange('endDate', e.target.value)}
                                className="form-input"
                            />
                        </div>
                    </div>

                    <div className="form-group">
                        <label>내용 검색</label>
                        <input
                            type="text"
                            placeholder="상담 내용"
                            value={filters.content}
                            onChange={(e) => onFilterChange('content', e.target.value)}
                            className="form-input"
                        />
                    </div>
                </div>
            </div>

            <div className="diary-items-list">
                {diaryLoading ? (
                    <div className="empty-message">상담 내역을 불러오는 중...</div>
                ) : diaries.length > 0 ? (
                    diaries.map((diary) => (
                        <div key={diary.seq} className="diary-item-card">
                            <div className="diary-item-top">
                                <div
                                    style={{
                                        fontSize: 'var(--font-xs)',
                                        color: 'var(--color-text-sub)',
                                        fontWeight: 'var(--weight-medium)',
                                    }}
                                >
                                    📅 {diary.date}
                                </div>
                                <div className="accordion-actions" onClick={stopRowToggle} onKeyDown={stopRowToggle}>
                                    <button
                                        type="button"
                                        className="btn-set btn-inline"
                                        disabled={deletingDiarySeq !== null}
                                        onClick={() => onEditDiary(diary)}
                                    >
                                        수정
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-set btn-inline btn-danger"
                                        disabled={deletingDiarySeq !== null}
                                        onClick={() => onDeleteDiary(diary)}
                                    >
                                        {deletingDiarySeq === diary.seq ? '삭제 중...' : '삭제'}
                                    </button>
                                </div>
                            </div>
                            <div style={{ fontSize: 'var(--font-base)', color: 'var(--color-text-main)' }}>
                                {diary.content}
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="empty-message">조건에 일치하는 기록이 없습니다.</div>
                )}
            </div>
        </div>
    );
}

export default UserAccordionList;
