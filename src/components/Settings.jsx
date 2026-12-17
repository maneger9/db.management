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

// 1. 검색 필터 분리 (인물 검색용 / 상담 내역 검색용)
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

// 💡 옵션 배열에서 value에 해당하는 label을 찾아주는 헬퍼 함수
const getOptionLabel = (options, value) => {
    const found = options.find((item) => item.value === value);
    return found ? found.label : value;
};

function Settings() {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [userFilters, setUserFilters] = useState(INITIAL_USER_FILTERS);
    const [selectedUser, setSelectedUser] = useState(null);

    // 선택된 유저의 상담 내역 관련 상태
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

    // 인물 검색 필터 변경 핸들러
    const handleUserFilterChange = useCallback((field, value) => {
        setUserFilters((prev) => ({ ...prev, [field]: value }));
    }, []);

    // 상담 내역 검색 필터 변경 핸들러
    const handleDiaryFilterChange = useCallback((field, value) => {
        setDiaryFilters((prev) => ({ ...prev, [field]: value }));
    }, []);

    // [1] 사용자 목록 조회 API
    const fetchUserData = useCallback(async (signal) => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (userFilters.name) params.append('name', userFilters.name);
            if (userFilters.path) params.append('path', userFilters.path);
            if (userFilters.status) params.append('status', userFilters.status);

            const response = await fetch(`/api/users?${params.toString()}`, { signal });
            const result = await response.json();

            setUsers(result);

            // 선택된 유저 유지 혹은 첫 번째 유저 자동 선택
            setSelectedUser((prevSelected) => {
                if (result.length === 0) return null;
                const stillExists = result.find((u) => u.seq === prevSelected?.seq);
                return stillExists || result[0];
            });
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('사용자 목록을 불러오는 중 오류가 발생했습니다:', error);
            }
        } finally {
            setLoading(false);
        }
    }, [userFilters]);

    // [2] 특정 사용자의 상담 내역(noteList) 조회 API
    const fetchDiaryList = useCallback(async (seq, signal) => {
        if (!seq) {
            setDiaries([]);
            return;
        }

        setDiaryLoading(true);
        try {
            const params = new URLSearchParams();
            params.append('seq', seq);
            if (diaryFilters.startDate) params.append('startDate', diaryFilters.startDate);
            if (diaryFilters.endDate) params.append('endDate', diaryFilters.endDate);
            if (diaryFilters.content) params.append('content', diaryFilters.content);

            const response = await fetch(`/api/noteList?${params.toString()}`, { signal });
            const result = await response.json();

            setDiaries(result);
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('상담 내역을 불러오는 중 오류가 발생했습니다:', error);
                setDiaries([]);
            }
        } finally {
            setDiaryLoading(false);
        }
    }, [diaryFilters]);

    // 사용자 목록 불러오기 Effect
    useEffect(() => {
        if (isRegisterOpen) return;
        const controller = new AbortController();
        fetchUserData(controller.signal);
        return () => controller.abort();
    }, [fetchUserData, isRegisterOpen]);

    // 사용자가 변경되거나 상담 내역 검색 조건이 바뀔 때 노트 목록 불러오기 Effect
    useEffect(() => {
        if (!selectedUser?.seq) return;
        const controller = new AbortController();
        fetchDiaryList(selectedUser.seq, controller.signal);
        return () => controller.abort();
    }, [selectedUser?.seq, diaryFilters, fetchDiaryList]);

    // 기록 추가 성공 시 목록 새로고침
    const handleDiaryAddSuccess = async () => {
        setIsDiaryModalOpen(false);
        if (selectedUser?.seq) {
            const controller = new AbortController();
            await fetchDiaryList(selectedUser.seq, controller.signal);
        }
    };

    const handleUserEditSuccess = async () => {
        setEditingUser(null);
        const controller = new AbortController();
        await fetchUserData(controller.signal);
    };

    const handleDiaryEditSuccess = async () => {
        setEditingDiary(null);
        if (selectedUser?.seq) {
            const controller = new AbortController();
            await fetchDiaryList(selectedUser.seq, controller.signal);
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

            if (selectedUser?.seq === user.seq) {
                setSelectedUser(null);
                setDiaries([]);
            }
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
        if (deleteLockRef.current || deletingDiarySeq !== null || !selectedUser?.seq) return;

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
            await fetchDiaryList(selectedUser.seq, controller.signal);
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
            {/* 상단 검색 조건 */}
            <UserSearchSection
                filters={userFilters}
                onFilterChange={handleUserFilterChange}
                onOpenRegister={() => setIsRegisterOpen(true)}
            />

            {/* 하단 메인 레이아웃 */}
            <div className="layout-grid">
                <UserListSection
                    users={users}
                    loading={loading}
                    selectedUserSeq={selectedUser?.seq}
                    deletingUserSeq={deletingUserSeq}
                    onSelectUser={(user) => {
                        setSelectedUser(user);
                        setDiaryFilters(INITIAL_DIARY_FILTERS); // 유저 변경 시 상세 검색 초기화
                    }}
                    onEditUser={setEditingUser}
                    onDeleteUser={handleDeleteUser}
                />

                <DiaryDetailSection
                    user={selectedUser}
                    diaries={diaries}
                    diaryLoading={diaryLoading}
                    filters={diaryFilters}
                    onFilterChange={handleDiaryFilterChange}
                    onOpenDiaryModal={() => setIsDiaryModalOpen(true)}
                    onEditUser={setEditingUser}
                    onDeleteUser={handleDeleteUser}
                    onEditDiary={setEditingDiary}
                    onDeleteDiary={handleDeleteDiary}
                    deletingUserSeq={deletingUserSeq}
                    deletingDiarySeq={deletingDiarySeq}
                />
            </div>

            {/* 기록 추가 모달 팝업 */}
            {isDiaryModalOpen && selectedUser && (
                <AddDiaryModal
                    userSeq={selectedUser.seq}
                    userName={selectedUser.name}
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

            {editingDiary && selectedUser && (
                <EditDiaryModal
                    diary={editingDiary}
                    userName={selectedUser.name}
                    onClose={() => setEditingDiary(null)}
                    onSuccess={handleDiaryEditSuccess}
                />
            )}
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/*                               서브 컴포넌트들                               */
/* -------------------------------------------------------------------------- */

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
                            <option key={value} value={value}>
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
                            <option key={value} value={value}>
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

function UserListSection({ users, loading, selectedUserSeq, deletingUserSeq, onSelectUser, onEditUser, onDeleteUser }) {
    return (
        <div className="diary-card user-list-container">
            <h3 className="user-list-title">목록 ({users.length}건)</h3>

            <ul className="user-list-ul">
                {loading ? (
                    <li className="empty-message">불러오는 중...</li>
                ) : users.length > 0 ? (
                    users.map((user) => {
                        const isSelected = selectedUserSeq === user.seq;
                        return (
                            <li key={user.seq} className="user-list-item">
                                <button
                                    type="button"
                                    onClick={() => onSelectUser(user)}
                                    className={`user-item-btn ${isSelected ? 'selected' : ''}`}
                                >
                                    <div className="user-item-row">
                                        <span style={{ fontSize: 'var(--font-base)' }}>{user.name}</span>
                                        <span style={{ fontSize: 'var(--font-xs)', color: 'var(--color-text-sub)' }}>
                                            {getOptionLabel(STATUS_OPTIONS, user.status)}
                                        </span>
                                        <span style={{ fontSize: 'var(--font-xs)', color: 'var(--color-primary)' }}>
                                            {getOptionLabel(PATH_OPTIONS, user.path)}
                                        </span>
                                    </div>
                                    <a
                                        href={`tel:${user.phone}`}
                                        className="user-item-phone"
                                        onClick={stopRowToggle}
                                        onKeyDown={stopRowToggle}
                                    >
                                        {user.phone}
                                    </a>
                                </button>
                                <div className="user-item-actions" onClick={stopRowToggle} onKeyDown={stopRowToggle}>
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
                            </li>
                        );
                    })
                ) : (
                    <li className="empty-message">검색 조건에 해당 인물이 없습니다.</li>
                )}
            </ul>
        </div>
    );
}

function DiaryDetailSection({
    user,
    diaries,
    diaryLoading,
    filters,
    onFilterChange,
    onOpenDiaryModal,
    onEditUser,
    onDeleteUser,
    onEditDiary,
    onDeleteDiary,
    deletingUserSeq,
    deletingDiarySeq,
}) {
    return (
        <div className="diary-card diary-right-container">
            <div className="diary-header-box">
                <h3 className="col_primary" style={{ fontSize: 'var(--font-base)' }}>
                    {user?.name ?? '-'} 님 /
                    유입경로: {user?.path ? getOptionLabel(PATH_OPTIONS, user.path) : '-'} /
                    상태: {user?.status ? getOptionLabel(STATUS_OPTIONS, user.status) : '-'}
                </h3>
                <h3 className="col_accent" style={{ fontSize: 'var(--font-xs)' }}>
                    {diaries.length}건
                </h3>
            </div>

            <div className="button-wrapper" style={{ gap: '0.35rem' }}>
                <button
                    type="button"
                    className="btn-set btn-inline"
                    onClick={() => user && onEditUser(user)}
                    disabled={!user || deletingUserSeq !== null}
                >
                    수정
                </button>
                <button
                    type="button"
                    className="btn-set btn-inline btn-danger"
                    onClick={() => user && onDeleteUser(user)}
                    disabled={!user || deletingUserSeq !== null}
                >
                    {user && deletingUserSeq === user.seq ? '삭제 중...' : '삭제'}
                </button>
                <button
                    type="button"
                    className="btn-set btn-inline"
                    onClick={onOpenDiaryModal}
                    disabled={!user}
                >
                    추가
                </button>
            </div>

            {/* 기록 내부 검색 조건 */}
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

                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '0.75rem', alignItems: 'end' }}>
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

            {/* 기록 목록 */}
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
                                <div className="accordion-actions">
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

export default Settings;