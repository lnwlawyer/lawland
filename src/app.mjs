        import {mergeMenuCatalog} from '../menu-catalog.mjs';
        import { LEGAL_STATUS_BADGES, buildKmExtraText, matchesKmFilters } from './km-discovery.mjs';
        import { ARTICLE_KIND_LABELS, mergeReaderWorkspaces, filterKnowledgeArticles, validateArticlePayload } from './km-workspace.mjs';
        import { QA_STATUS_LABELS, validateQuestionPayload, validateAnswerPayload, filterLegalQuestions, validateArticleCommentPayload, sortArticleComments } from './km-qa.mjs';
        import { applyMarkdownFormat, parseInlineSegments, parseFormattedBlocks, sortQuestionsWithPins, buildFaqFromQuestion, computeModerationCounts } from './km-editorial.mjs';
        import { extractArticleHeadings, buildCleanCitation, normalizeReadingTheme, searchUnifiedQuickItems } from './km-minimal-ux.mjs';
        import { buildVersionEntry, computeLineDiff, resolveSupersededTarget, findRelatedKnowledge, findDueForReview } from './km-lifecycle.mjs';
        import { normalizeUserRole, getRoleCapabilities, buildNotification, countUnreadNotifications, validateIssueReport } from './km-community-workflow.mjs';
        import { DEFAULT_CURATED_COLLECTIONS, DEFAULT_FIELD_CHECKLISTS, computeChecklistProgress, recordArticleFeedback, summarizeKnowledgeGaps } from './km-actionable.mjs';
        import { buildAmendmentTimeline, formatVerificationBadge, findCitedByReferences, DEFAULT_LAND_GLOSSARY, searchGlossary, DEFAULT_DECISION_TREES, evaluateDecisionStep } from './km-legal-intelligence.mjs';
        import { DEFAULT_QUICK_CARDS, stepQuickCardIndex, createCaseFolder, addItemToCaseFolder, exportCaseFolderSummary, saveHighlightClip, removeHighlightClip } from './km-study-workspace.mjs';
        import { ARTICLE_HUB_MODES, DEFAULT_STUDY_TOPICS, ALL_STUDY_TOPICS, groupStudyTopics, normalizeArticleHubMode, buildArticleSummaryMeta, resolveStudyTopicBundle } from './km-article-hub.mjs';
        import { DEFAULT_LEARNING_PATHS, DEFAULT_CASE_SCENARIOS, DEFAULT_MISCONCEPTIONS, DEFAULT_COMPARATIVE_GLOSSARY, computeLearningPathProgress, updateSpacedReviewState, summarizeSpacedReview, filterGlossaryEntries } from './km-learning-hub.mjs';
        import { validateQuickCardDraft, DEFAULT_QUICK_QUIZ, evaluateQuizAnswers, buildSideBySideComparison } from './km-studio-quiz-compare.mjs';
        import { normalizeTelemetryQuery, retrieveGroundedContext, buildLegalAiPromptPayload, composeLocalGroundedAnswer, LEGAL_AI_DISCLAIMER } from './km-intelligence.mjs';
        import { buildBreadcrumbs, searchCommandItems, resolveMobileNavTab } from './ux-navigation.mjs';
        import { buildTopTagChips, exportReaderWorkspaceMarkdown, exportReaderWorkspaceJson, parseImportedWorkspaceJson, nextListFocusIndex, downloadTextFile } from './km-ergonomics.mjs';
        // Import Firebase Functions
        import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
        import { getAuth, signInWithPopup, GoogleAuthProvider, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
        import { getFirestore, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, getDocs, collection, query, where, limit, startAfter, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

        // Register a same-origin worker; avoid unsupported blob service-worker URLs.
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('./service-worker.js')
                    .catch(error => console.warn('Service Worker registration failed:', error));
            });
        }

        // --- ส่วนการตั้งค่า FIREBASE (ต้องแก้ไข) ---
        const firebaseConfig = {
            apiKey: "AIzaSyD47rhbngXw3LXIsYa97OsKpuBA28c7faw",
            authDomain: "land-law-ea2bb.firebaseapp.com",
            projectId: "land-law-ea2bb",
            storageBucket: "land-law-ea2bb.firebasestorage.app",
            messagingSenderId: "857909535391",
            appId: "1:857909535391:web:d6bc0679725d5f557a38aa"
        };

        // --- Initialize Firebase ---
        let auth;
        let contentDb;
        try {
            const app = initializeApp(firebaseConfig);
            auth = getAuth(app);
            contentDb = getFirestore(app);
        } catch (e) {
            console.warn("Firebase authentication initialization failed.");
        }

        // --- DOM Elements ---
        const loginPage = document.getElementById('loginPage');
        const mainLayout = document.getElementById('mainLayout');
        const loginErrorMsg = document.getElementById('loginErrorMsg');
        const userDisplay = document.getElementById('userDisplay');
        const googleLoginBtn = document.getElementById('googleLoginBtn');
        const emailLoginForm = document.getElementById('emailLoginForm');
        const logoutBtn = document.getElementById('logoutBtn');
        
        // Mobile Menu Elements
        const mobileMenuBtn = document.getElementById('mobileMenuBtn');
        const closeSidebarBtn = document.getElementById('closeSidebarBtn');
        const sidebar = document.getElementById('sidebar');
        const sidebarOverlay = document.getElementById('sidebarOverlay');

        // --- Auth Logic ---
        
        let roleRoutingGeneration = 0;
        let verifiedAdmin = false;
        // 1. Handle Auth State Change
        if (auth) {
            onAuthStateChanged(auth, async (user) => {
                const routingGeneration = ++roleRoutingGeneration;
                if (!user) {
                    showLoginScreen();
                    return;
                }
                // A single login entry point routes users by a freshly verified claim.
                loginPage.classList.add('hidden');
                mainLayout.classList.add('hidden');
                try {
                    const token = await user.getIdTokenResult(true);
                    if (routingGeneration !== roleRoutingGeneration || auth.currentUser?.uid !== user.uid) return;
                    const isAdmin = token.claims.admin === true;
                    verifiedAdmin = isAdmin;
                    document.getElementById('adminWorkspace').classList.toggle('hidden', !isAdmin);
                    showMainApp(user);
                } catch (error) {
                    if (routingGeneration !== roleRoutingGeneration) return;
                    console.error('Role verification failed:', error);
                    showLoginScreen();
                    showError('ไม่สามารถตรวจสอบสิทธิ์บัญชีได้ กรุณาเข้าสู่ระบบใหม่');
                }
            });
        } else {
            // Fail closed when authentication cannot be initialized.
            showError("ไม่สามารถเชื่อมต่อระบบยืนยันตัวตนได้ กรุณาลองใหม่ภายหลัง");
        }

        // 2. Login Functions
        async function handleGoogleLogin() {
            if (!auth) return alert("กรุณาตั้งค่า Firebase Config ก่อน");
            const provider = new GoogleAuthProvider();
            try {
                await signInWithPopup(auth, provider);
            } catch (error) {
                console.error(error);
                showError("ไม่สามารถเข้าสู่ระบบด้วย Google ได้ กรุณาลองใหม่อีกครั้ง");
            }
        }

        async function handleEmailLogin(e) {
            e.preventDefault();
            if (!auth) return;
            
            const email = document.getElementById('emailInput').value;
            const password = document.getElementById('passwordInput').value;
            
            try {
                await signInWithEmailAndPassword(auth, email, password);
            } catch (error) {
                console.error(error);
                let msg = "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
                if (error.code === 'auth/user-not-found') msg = "ไม่พบผู้ใช้งานนี้";
                if (error.code === 'auth/wrong-password') msg = "รหัสผ่านผิด";
                showError(msg);
            }
        }

        async function handleLogout() {
            if (auth) {
                await signOut(auth);
            } else {
                showError("ไม่สามารถเชื่อมต่อระบบยืนยันตัวตนได้ กรุณาลองใหม่ภายหลัง");
            }
        }

        // 3. UI Helper Functions
        let authSessionGeneration = 0;
        let activeAuthenticatedUid = null;
        function showMainApp(user) {
            if (activeAuthenticatedUid !== user.uid) {
                authSessionGeneration++;
                documentPrefetchGeneration++;
                latestNavigationRequest++;
                historyStack = [];
                documentData = Object.create(null);
                firebaseSearchDocuments = [];
                firebaseSearchLoadState = 'pending';
                firebaseSearchPromise = null;
                firebaseSearchCursor = null;
                firebaseSearchFinished = false;
            loadedDocumentSheets = new Set();
            pendingDocumentSheets.clear();
            refreshingDocumentSheets.clear();
            favoriteDocumentLinks.clear();
                mainMenuData = [];
                subMenuData = Object.create(null);
                window.appInitialized = false;
                activeAuthenticatedUid = user.uid;
            }
            loginPage.classList.add('hidden');
            mainLayout.classList.remove('hidden');
            userDisplay.textContent = user.email;
            const roleBadge = document.getElementById('userRoleBadge');
            if (roleBadge) {
                roleBadge.textContent = verifiedAdmin ? '🛡️ ผู้ดูแลระบบ' : '📖 ผู้อ่าน';
                roleBadge.dataset.role = verifiedAdmin ? 'admin' : 'reader';
            }
            
            // Start the original app logic
            if (!window.appInitialized) {
                window.appInitialized = true;
                const sessionGeneration = authSessionGeneration;
                initApp(sessionGeneration).catch(error => {
                    if (sessionGeneration !== authSessionGeneration) return;
                    window.appInitialized = false;
                    console.error('Application initialization failed:', error);
                });
            }
        }

        function showLoginScreen() {
            activeAuthenticatedUid = null;
            authSessionGeneration++;
            window.appInitialized = false;
            document.getElementById('adminWorkspace').classList.add('hidden');
            verifiedAdmin = false;
            documentPrefetchGeneration++;
            pendingDocumentSheets.clear();
            // Invalidate in-flight navigation and clear session-scoped document data.
            latestNavigationRequest++;
            historyStack = [];
            documentData = Object.create(null);
            loadedDocumentSheets = new Set();
            documentCacheGeneration++;
            pendingDocumentSheets.clear();
            favoriteDocumentLinks.clear();
            mainMenuData = [];
            subMenuData = {};
            mainLayout.classList.add('hidden');
            loginPage.classList.remove('hidden');
            document.getElementById('emailInput').value = '';
            document.getElementById('passwordInput').value = '';
        }

        function showError(msg) {
            loginErrorMsg.textContent = msg;
            loginErrorMsg.classList.remove('hidden');
        }
        
        // --- Mobile Menu Logic ---
        function toggleSidebar() {
            sidebar.classList.toggle('open');
            sidebarOverlay.classList.toggle('hidden');
        }

        // --- Event Listeners ---
        googleLoginBtn.addEventListener('click', handleGoogleLogin);
        emailLoginForm.addEventListener('submit', handleEmailLogin);
        logoutBtn.addEventListener('click', handleLogout);
        
        // Mobile Menu Listeners
        if(mobileMenuBtn) mobileMenuBtn.addEventListener('click', toggleSidebar);
        if(closeSidebarBtn) closeSidebarBtn.addEventListener('click', toggleSidebar);
        if(sidebarOverlay) sidebarOverlay.addEventListener('click', toggleSidebar);


        // ---------------------------------------------------------
        // --- ORIGINAL APPLICATION LOGIC (Adapted for Module) ---
        // ---------------------------------------------------------

        const mainContentDisplay = document.getElementById('mainContentDisplay');
        const mainContentTitle = document.getElementById('mainContentTitle');
        const sidebarNavContainer = document.getElementById('sidebar-nav-container');
        const messageBox = document.getElementById('messageBox');
        
        // --- GOOGLE SHEETS CONFIGURATION ---
        const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbwG82PSvIQjy7Ujmab4btojXbgHp2ECYJ9Lm4G49rwnSQS-7I4TbQ-tAB9UCi5zKUsZ/exec';

        // Settings V2: local, non-sensitive preferences only.
        const SETTINGS_KEY = 'lawland-settings-v2';
        const SETTINGS_DEFAULTS = Object.freeze({ fontSize: 'normal', density: 'comfortable', documentSort: 'original', prefetch: true });
        function readSettings() {
            try {
                const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
                const value = { ...SETTINGS_DEFAULTS };
                if (['small', 'normal', 'large'].includes(saved.fontSize) || ['xs', 'xl', 'xxl'].includes(saved.fontSize)) value.fontSize = saved.fontSize;
                if (['compact', 'comfortable'].includes(saved.density)) value.density = saved.density;
                if (['original', 'asc', 'desc'].includes(saved.documentSort)) value.documentSort = saved.documentSort;
                if (typeof saved.prefetch === 'boolean') value.prefetch = saved.prefetch;
                return value;
            } catch { return { ...SETTINGS_DEFAULTS }; }
        }
        let appSettings = readSettings();
        const FONT_SIZE_LEVELS = Object.freeze([
            { key: 'xs', scale: '0.85', label: 'เล็กมาก · 85%' },
            { key: 'small', scale: '0.92', label: 'เล็ก · 92%' },
            { key: 'normal', scale: '1', label: 'ปกติ · 100%' },
            { key: 'large', scale: '1.12', label: 'ใหญ่ · 112%' },
            { key: 'xl', scale: '1.25', label: 'ใหญ่มาก · 125%' },
            { key: 'xxl', scale: '1.4', label: 'ใหญ่พิเศษ · 140%' }
        ]);
        function getFontLevelIndex(key) {
            const idx = FONT_SIZE_LEVELS.findIndex(item => item.key === key);
            return idx >= 0 ? idx : 2;
        }
        function applyDisplaySettings() {
            const idx = getFontLevelIndex(appSettings.fontSize);
            const level = FONT_SIZE_LEVELS[idx];
            document.documentElement.style.setProperty('--lawland-user-font-scale', level.scale);
            document.documentElement.dataset.fontSize = level.key;
            document.documentElement.classList.toggle('lawland-compact', appSettings.density === 'compact');
            const slider = document.getElementById('quickFontSlider');
            if (slider) slider.value = String(idx);
            const labelEl = document.getElementById('quickFontLabel');
            if (labelEl) labelEl.textContent = level.label;
            const decBtn = document.getElementById('quickFontSmallBtn');
            if (decBtn) decBtn.disabled = idx <= 0;
            const incBtn = document.getElementById('quickFontLargeBtn');
            if (incBtn) incBtn.disabled = idx >= FONT_SIZE_LEVELS.length - 1;
            const normBtn = document.getElementById('quickFontNormalBtn');
            if (normBtn) normBtn.classList.toggle('active', level.key === 'normal');
            const selectEl = document.getElementById('settingFontSize');
            if (selectEl && selectEl.value !== level.key) selectEl.value = level.key;
        }
        function saveSettings(patch) {
            appSettings = { ...appSettings, ...patch };
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(appSettings));
            applyDisplaySettings();
        }
        // --- DATA STORAGE ---
        let historyStack = [];
        let mainMenuData = [];
        let subMenuData = {};
        let documentData = Object.create(null);
        let loadedDocumentSheets = new Set();
        const globalSearchFailedSheets = new Set();
        let documentSearchShortcutHandler = null;
        const favoriteDocumentLinks = new Set();
        const defaultImageUrl = "https://placehold.co/100x100/d1fae5/065f46?text=%3F";

        const ICONS = {
            home: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"/></svg>`,
            law: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M14.121 15.536c-1.171 1.952-3.07 1.952-4.242 0-1.172-1.953-1.172-5.119 0-7.072 1.171-1.952 3.07-1.952 4.242 0 1.172 1.953 1.172 5.119 0 7.072z" /><path stroke-linecap="round" stroke-linejoin="round" d="M12 6V4m0 16v-2m8-6h2m-18 0h2m14-4l1.414-1.414M5.414 18.586L4 20m14.142 0l-1.414-1.414M5.414 5.414L4 4" /></svg>`,
            ministerial_regs: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>`,
            orders: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>`,
            circulars: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>`,
            court_rulings: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v.01" /><path stroke-linecap="round" stroke-linejoin="round" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.546-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`,
            krisdika_rulings: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v11.494m-5.747-8.994l11.494 0M4.753 12l14.494 0" /></svg>`,
            articles: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>`,
            settings: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>`,
            about: `<svg class="icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>`
        }
        
        // --- THEME SWITCHER LOGIC ---
        const themes = {
            mint: {
                '--app-bg': '#f0fdfa', '--app-bg-pattern': '#d1fae5', '--sidebar-gradient-start': '#34d399', '--sidebar-gradient-end': '#059669', '--sidebar-text': '#a7f3d0', '--sidebar-text-hover': '#ffffff', '--active-menu-bg': '#ffffff', '--active-menu-text': '#047857', '--card-bg': '#f0fdfa', '--card-border': '#d1fae5', '--card-text': '#065f46', '--card-hover-bg': '#10b981', '--card-hover-text': '#ffffff', '--card-image-bg': '#a7f3d0', '--button-primary-bg': '#10b981', '--button-primary-hover-bg': '#059669', '--document-hover-border': '#6ee7b7',
            },
            blue: {
                '--app-bg': '#eff6ff', '--app-bg-pattern': '#dbeafe', '--sidebar-gradient-start': '#60a5fa', '--sidebar-gradient-end': '#2563eb', '--sidebar-text': '#dbeafe', '--sidebar-text-hover': '#ffffff', '--active-menu-bg': '#ffffff', '--active-menu-text': '#1d4ed8', '--card-bg': '#eff6ff', '--card-border': '#dbeafe', '--card-text': '#1e40af', '--card-hover-bg': '#3b82f6', '--card-hover-text': '#ffffff', '--card-image-bg': '#bfdbfe', '--button-primary-bg': '#3b82f6', '--button-primary-hover-bg': '#2563eb', '--document-hover-border': '#93c5fd',
            },
            purple: {
                '--app-bg': '#eef2ff', '--app-bg-pattern': '#e0e7ff', '--sidebar-gradient-start': '#818cf8', '--sidebar-gradient-end': '#4338ca', '--sidebar-text': '#e0e7ff', '--sidebar-text-hover': '#ffffff', '--active-menu-bg': '#ffffff', '--active-menu-text': '#3730a3', '--card-bg': '#eef2ff', '--card-border': '#c7d2fe', '--card-text': '#312e81', '--card-hover-bg': '#4f46e5', '--card-hover-text': '#ffffff', '--card-image-bg': '#c7d2fe', '--button-primary-bg': '#4f46e5', '--button-primary-hover-bg': '#4338ca', '--document-hover-border': '#818cf8'
            },
            pink: {
                '--app-bg': '#fff1f2', '--app-bg-pattern': '#ffe4e6', '--sidebar-gradient-start': '#fb7185', '--sidebar-gradient-end': '#be123c', '--sidebar-text': '#ffe4e6', '--sidebar-text-hover': '#ffffff', '--active-menu-bg': '#ffffff', '--active-menu-text': '#9f1239', '--card-bg': '#fff1f2', '--card-border': '#fecdd3', '--card-text': '#881337', '--card-hover-bg': '#e11d48', '--card-hover-text': '#ffffff', '--card-image-bg': '#fda4af', '--button-primary-bg': '#e11d48', '--button-primary-hover-bg': '#be123c', '--document-hover-border': '#fb7185'
            },
            orange: {
                '--app-bg': '#faf7f2', '--app-bg-pattern': '#eee5d8', '--sidebar-gradient-start': '#b8a58d', '--sidebar-gradient-end': '#786550', '--sidebar-text': '#f5ede3', '--sidebar-text-hover': '#ffffff', '--active-menu-bg': '#ffffff', '--active-menu-text': '#5c4835', '--card-bg': '#faf7f2', '--card-border': '#e8ded0', '--card-text': '#4b3b2a', '--card-hover-bg': '#80694f', '--card-hover-text': '#ffffff', '--card-image-bg': '#dac8b4', '--button-primary-bg': '#80694f', '--button-primary-hover-bg': '#66513c', '--document-hover-border': '#b8a58d'
            },
            classic: {
                '--app-bg': '#f8fafc', '--app-bg-pattern': '#e2e8f0', '--sidebar-gradient-start': '#64748b', '--sidebar-gradient-end': '#334155', '--sidebar-text': '#e2e8f0', '--sidebar-text-hover': '#ffffff', '--active-menu-bg': '#ffffff', '--active-menu-text': '#334155', '--card-bg': '#f8fafc', '--card-border': '#cbd5e1', '--card-text': '#1e293b', '--card-hover-bg': '#475569', '--card-hover-text': '#ffffff', '--card-image-bg': '#cbd5e1', '--button-primary-bg': '#475569', '--button-primary-hover-bg': '#334155', '--document-hover-border': '#94a3b8'
            },
            dark: {
                '--app-bg': '#111827', '--app-bg-pattern': '#1f2937', '--sidebar-gradient-start': '#374151', '--sidebar-gradient-end': '#111827', '--sidebar-text': '#9ca3af', '--sidebar-text-hover': '#ffffff', '--active-menu-bg': '#10b981', '--active-menu-text': '#ffffff', '--card-bg': '#1f2937', '--card-border': '#374151', '--card-text': '#d1d5db', '--card-hover-bg': '#10b981', '--card-hover-text': '#ffffff', '--card-image-bg': '#4b5563', '--button-primary-bg': '#10b981', '--button-primary-hover-bg': '#059669', '--document-hover-border': '#10b981',
            }
        };
        
        function applyTheme(themeName) {
            const theme = themes[themeName];
            if (!theme) return;

            document.documentElement.dataset.theme = themeName;
            for (const [key, value] of Object.entries(theme)) {
                document.documentElement.style.setProperty(key, value);
            }
            const themeMeta = document.querySelector('meta[name="theme-color"]');
            if (themeMeta && theme['--sidebar-gradient-end']) {
                themeMeta.setAttribute('content', theme['--sidebar-gradient-end']);
            }
            localStorage.setItem('document_system_theme', themeName);
            updateActiveThemeButton();
        }

        function updateActiveThemeButton() {
            const themeSelector = document.getElementById('theme-selector');
            if (!themeSelector) return;

            const currentTheme = localStorage.getItem('document_system_theme') || 'mint';
            
            themeSelector.querySelectorAll('button').forEach(button => {
                if (button.dataset.theme === currentTheme) {
                    button.classList.add('active');
                } else {
                    button.classList.remove('active');
                }
            });
        }
        
        function loadTheme() {
            const savedTheme = localStorage.getItem('document_system_theme') || 'mint';
            applyTheme(savedTheme);
        }

        async function fetchData(sheetName, { notifyOnError = true } = {}) {
            if (WEB_APP_URL === 'ให้ใส่_URL_ของ_WEB_APP_ที่คุณได้มาที่นี่') {
                throw new Error("WEB_APP_URL is not configured.");
            }
            try {
                const url = new URL(WEB_APP_URL);
                url.searchParams.append('sheetName', sheetName);

                // Bound the wait for external data without changing the API contract.
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 15000);
                let result;
                try {
                    const response = await fetch(url, {
                        method: 'GET',
                        redirect: 'follow',
                        signal: controller.signal
                    });
                    if (!response.ok) {
                        throw new Error(`Network response was not ok for sheet: ${sheetName}. Status: ${response.status}`);
                    }
                    result = await response.json();
                } finally {
                    clearTimeout(timeoutId);
                }
                if (!result || typeof result !== 'object' || result.success !== true || !Array.isArray(result.data)) {
                    throw new Error('Invalid data response for sheet: ' + sheetName);
                }
                return result.data;
            } catch (error) {
                console.error(`Error fetching data for sheet ${sheetName}:`, error);
                if (notifyOnError) showMessage(`ไม่สามารถโหลดข้อมูลชีท ${sheetName} ได้`, 'error');
                throw error; // Re-throw the error to be caught by the caller
            }
        }

        async function loadPublishedMenuOverrides(session) {
            if(!contentDb)return [];
            try{
                const snapshot=await getDocs(query(collection(contentDb,'menuOverrides'),where('active','==',true),limit(500)));
                if(session!==authSessionGeneration)return [];
                return snapshot.docs.map(x=>({id:x.id,...x.data()}));
            }catch(error){
                console.warn('Menu overrides unavailable; using original Sheets menus',error?.code||'unknown');
                return [];
            }
        }
        // Sheets are partitioned by top-level MainMenu, not by nested submenu IDs.
        function documentRootMenuId(contentId) {
            const mainIds = new Set(mainMenuData.map(item => item.menuId));
            const visited = new Set();
            let id = contentId;
            while (!mainIds.has(id) && !visited.has(id)) {
                visited.add(id);
                const parent = Object.values(subMenuData).flat().find(item => item.subMenuId === id)?.parentMenuId;
                if (!parent) break;
                id = parent;
            }
            return mainIds.has(id) ? id : historyStack[0];
        }
        function buildDataStructures(mainMenus, allSubMenus) {
            if (!Array.isArray(mainMenus) || !Array.isArray(allSubMenus)) {
                throw new TypeError('Menu data must be arrays');
            }
            mainMenuData = mainMenus.filter(item => item && typeof item === 'object' && typeof item.menuId === 'string');
            subMenuData = Object.create(null);
            
            // Group all sub-menus by their parent ID
            allSubMenus.forEach(item => {
                if (!item || typeof item !== 'object' || typeof item.parentMenuId !== 'string' || typeof item.subMenuId !== 'string') return;
                const parentId = item.parentMenuId;
                if (!subMenuData[parentId]) {
                    subMenuData[parentId] = [];
                }
                subMenuData[parentId].push(item);
            });
        }
        
        // Escape external sheet values before interpolating into HTML markup.
        function escapeHtml(value) {
            return String(value ?? '').replace(/[&<>"']/g, char => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[char]);
        }

        function safeExternalUrl(value) {
            try {
                const url = new URL(String(value ?? ''), window.location.href);
                return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
            } catch {
                return '';
            }
        }

        function documentEmbedUrl(value) {
            const safeUrl = safeExternalUrl(value);
            if (!safeUrl) return '';
            const url = new URL(safeUrl);
            const host = url.hostname.toLowerCase();
            if (host === 'drive.google.com') {
                const match = url.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/);
                if (match) return 'https://drive.google.com/file/d/' + match[1] + '/preview';
            }
            return safeUrl;
        }

        const readerStorageKey = 'lawland-reader-workspace-v1';
        const learningProgressStorageKey = 'lawland-learning-progress-v1';
        const spacedReviewStorageKey = 'lawland-spaced-review-v1';
        let currentReaderDocument = null;
        function readLearningWorkspaceExtras() {
            let completedLessons = [];
            let spacedReview = {};
            try {
                const rawLessons = JSON.parse(localStorage.getItem(learningProgressStorageKey) || '[]');
                if (Array.isArray(rawLessons)) completedLessons = rawLessons;
            } catch {}
            try {
                const rawReview = JSON.parse(localStorage.getItem(spacedReviewStorageKey) || '{}');
                if (rawReview && typeof rawReview === 'object' && !Array.isArray(rawReview)) spacedReview = rawReview;
            } catch {}
            return { completedLessons, spacedReview };
        }
        let autoWorkspaceSyncTimer = null;
        function scheduleAutoWorkspaceSync() {
            if (!auth?.currentUser || !contentDb) return;
            clearTimeout(autoWorkspaceSyncTimer);
            autoWorkspaceSyncTimer = setTimeout(() => {
                void syncReaderWorkspaceWithCloud({ silent: true });
            }, 1200);
        }
        function writeLearningWorkspaceExtras({ completedLessons = [], spacedReview = {} } = {}, { skipAutoSync = false } = {}) {
            try { localStorage.setItem(learningProgressStorageKey, JSON.stringify(completedLessons)); } catch {}
            try { localStorage.setItem(spacedReviewStorageKey, JSON.stringify(spacedReview)); } catch {}
            if (!skipAutoSync) scheduleAutoWorkspaceSync();
        }
        function readReaderState() {
            try {
                const state = JSON.parse(localStorage.getItem(readerStorageKey) || '{}');
                return {
                    recent: Array.isArray(state.recent) ? state.recent.slice(0, 12) : [],
                    later: Array.isArray(state.later) ? state.later.slice(0, 30) : [],
                    notes: state.notes && typeof state.notes === 'object' && !Array.isArray(state.notes) ? state.notes : {}
                };
            } catch { return { recent: [], later: [], notes: {} }; }
        }
        function writeReaderState(state, { skipAutoSync = false } = {}) {
            try {
                localStorage.setItem(readerStorageKey, JSON.stringify(state));
                if (!skipAutoSync) scheduleAutoWorkspaceSync();
                return true;
            } catch { return false; }
        }
        async function syncReaderWorkspaceWithCloud({ silent = false } = {}) {
            const btn = document.getElementById('syncWorkspaceBtn');
            const statusEl = document.getElementById('workspaceSyncStatus');
            const user = auth?.currentUser;
            if (!user || !contentDb) {
                if (statusEl) statusEl.textContent = 'กรุณาเข้าสู่ระบบด้วยบัญชี Google ก่อนซิงก์คลังส่วนตัว';
                return;
            }
            const session = authSessionGeneration;
            if (btn) btn.disabled = true;
            if (statusEl) statusEl.textContent = 'กำลังซิงก์คลังส่วนตัวกับบัญชี Google ของคุณ...';
            try {
                const ref = doc(contentDb, 'userWorkspaces', user.uid);
                const snap = await getDoc(ref);
                if (session !== authSessionGeneration || auth.currentUser?.uid !== user.uid) return;
                const cloudData = snap.exists() ? snap.data() : {};
                const localCombined = { ...readReaderState(), ...readLearningWorkspaceExtras() };
                const merged = mergeReaderWorkspaces(localCombined, cloudData);
                writeReaderState({ recent: merged.recent, later: merged.later, notes: merged.notes }, { skipAutoSync: true });
                writeLearningWorkspaceExtras({ completedLessons: merged.completedLessons, spacedReview: merged.spacedReview }, { skipAutoSync: true });
                await setDoc(ref, { ...merged, updatedAt: serverTimestamp() });
                if (session !== authSessionGeneration) return;
                if (statusEl) statusEl.textContent = '🔒 ซิงก์ส่วนตัวบนบัญชี Google สำเร็จแล้ว (' + merged.recent.length + ' อ่านล่าสุด · ' + merged.later.length + ' อ่านภายหลัง · ' + merged.completedLessons.length + ' บทเรียน)';
                renderReaderWorkspace();
            } catch (err) {
                if (session === authSessionGeneration && statusEl) {
                    statusEl.textContent = 'ซิงก์ไม่สำเร็จ: ' + (err?.code || 'โปรดตรวจสอบการเชื่อมต่อ');
                }
            } finally {
                if (btn) btn.disabled = false;
            }
        }
        let kmArticlesCache = null;
        let kmArticlesState = 'idle';
        async function loadPublishedKmArticles(session) {
            if (!contentDb) { kmArticlesState = 'error'; return []; }
            if (kmArticlesCache && kmArticlesState === 'ready') return kmArticlesCache;
            kmArticlesState = 'loading';
            try {
                const snap = await getDocs(query(collection(contentDb, 'knowledgeArticles'), where('status', '==', 'published'), limit(50)));
                if (session !== authSessionGeneration) return [];
                kmArticlesCache = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                kmArticlesState = 'ready';
                return kmArticlesCache;
            } catch {
                if (session === authSessionGeneration) kmArticlesState = 'error';
                return [];
            }
        }
        const articleCommentsCache = new Map();
        function documentCommentKey(url) {
            const raw = String(url || '').trim();
            let h1 = 0x811c9dc5;
            let h2 = 0x811c9dc5;
            for (let i = 0; i < raw.length; i++) {
                const c = raw.charCodeAt(i);
                h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
                h2 = Math.imul(h2 ^ (c + i), 0x01000193) >>> 0;
            }
            return 'doc_' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
        }
        async function loadComments(parentCollection, parentId, forceRefresh = false) {
            if (!parentCollection || !parentId || !contentDb) return [];
            const cacheKey = `${parentCollection}:${parentId}`;
            if (!forceRefresh && articleCommentsCache.has(cacheKey)) return articleCommentsCache.get(cacheKey);
            const session = authSessionGeneration;
            try {
                const snap = await getDocs(query(collection(contentDb, parentCollection, parentId, 'comments'), limit(60)));
                if (session !== authSessionGeneration) return [];
                const sorted = sortArticleComments(snap.docs.map(d => ({ id: d.id, ...d.data() })));
                articleCommentsCache.set(cacheKey, sorted);
                return sorted;
            } catch {
                return [];
            }
        }
        async function loadArticleComments(articleId, forceRefresh = false) {
            return loadComments('knowledgeArticles', articleId, forceRefresh);
        }
        function renderArticleCommentsSection(articleId, hostEl, comments, summaryEl) {
            return renderCommentsSection('knowledgeArticles', articleId, hostEl, comments, summaryEl, '💬 ความคิดเห็นต่อบทความ');
        }
        function renderCommentsSection(parentCollection, parentId, hostEl, comments, summaryEl, summaryLabel = '💬 ความคิดเห็นต่อบทความ') {
            if (!hostEl) return;
            hostEl.replaceChildren();
            if (summaryEl) {
                summaryEl.textContent = `${summaryLabel} (${comments.length})`;
            }

            const listWrap = document.createElement('div');
            listWrap.className = 'km-comments-list';
            if (!comments.length) {
                const empty = document.createElement('p');
                empty.className = 'km-comments-empty';
                empty.textContent = 'ยังไม่มีความคิดเห็น ร่วมแลกเปลี่ยนความเห็นหรือสอบถามเพิ่มเติมได้ด้านล่างครับ';
                listWrap.append(empty);
            }

            let replyTarget = { number: 0, author: '' };
            const replyBar = document.createElement('div');
            replyBar.className = 'km-comment-reply-bar';
            replyBar.hidden = true;
            const replyText = document.createElement('span');
            const cancelReplyBtn = document.createElement('button');
            cancelReplyBtn.type = 'button';
            cancelReplyBtn.className = 'km-comment-link-btn';
            cancelReplyBtn.textContent = 'ยกเลิก';
            cancelReplyBtn.addEventListener('click', () => {
                replyTarget = { number: 0, author: '' };
                replyBar.hidden = true;
            });
            replyBar.append(replyText, cancelReplyBtn);

            const textarea = document.createElement('textarea');
            textarea.className = 'km-comment-input';
            textarea.rows = 2;
            textarea.maxLength = 2000;
            textarea.required = true;
            textarea.placeholder = 'แสดงความคิดเห็นหรือแลกเปลี่ยนแนวทางปฏิบัติ...';

            for (const c of comments) {
                const post = document.createElement('div');
                post.className = 'km-comment-item';
                const meta = document.createElement('div');
                meta.className = 'km-comment-meta';
                const num = document.createElement('span');
                num.className = 'km-comment-num';
                num.textContent = 'ความคิดเห็นที่ ' + c.commentNumber;
                const author = document.createElement('strong');
                author.textContent = String(c.authorName || 'สมาชิก');
                meta.append(num, author);
                if (c.isAdmin) {
                    const badge = document.createElement('span');
                    badge.className = 'km-comment-admin-badge';
                    badge.textContent = 'ผู้ดูแลระบบ';
                    meta.append(badge);
                }
                post.append(meta);

                if (c.replyToNumber > 0) {
                    const quote = document.createElement('div');
                    quote.className = 'km-comment-reply-quote';
                    quote.textContent = 'ตอบกลับ ความคิดเห็นที่ ' + c.replyToNumber + (c.replyToAuthor ? ' (' + c.replyToAuthor + ')' : '');
                    post.append(quote);
                }

                const body = document.createElement('div');
                body.className = 'km-comment-body';
                body.textContent = String(c.body || '');
                post.append(body);

                const actions = document.createElement('div');
                actions.className = 'km-comment-actions';
                const replyBtn = document.createElement('button');
                replyBtn.type = 'button';
                replyBtn.className = 'km-comment-link-btn';
                replyBtn.textContent = 'ตอบกลับ คห.นี้';
                replyBtn.addEventListener('click', () => {
                    replyTarget = { number: c.commentNumber, author: String(c.authorName || 'สมาชิก') };
                    replyText.textContent = 'กำลังตอบกลับ ความคิดเห็นที่ ' + replyTarget.number + ' (' + replyTarget.author + ')';
                    replyBar.hidden = false;
                    textarea.focus();
                });
                if (auth?.currentUser) {
                    actions.append(replyBtn);
                }

                const canDelete = isVerifiedAdminSession || (auth?.currentUser?.uid && auth.currentUser.uid === c.authorUid);
                if (canDelete && c.id) {
                    const delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    delBtn.className = 'km-comment-link-btn km-comment-del-btn';
                    delBtn.textContent = 'ลบ';
                    delBtn.addEventListener('click', async () => {
                        if (!contentDb || !auth?.currentUser) return;
                        try {
                            await deleteDoc(doc(contentDb, parentCollection, parentId, 'comments', c.id));
                            const updated = await loadComments(parentCollection, parentId, true);
                            renderCommentsSection(parentCollection, parentId, hostEl, updated, summaryEl, summaryLabel);
                        } catch {
                            showToast('ไม่สามารถลบความคิดเห็นได้ในขณะนี้');
                        }
                    });
                    actions.append(delBtn);
                }
                post.append(actions);
                listWrap.append(post);
            }
            hostEl.append(listWrap);

            if (!auth?.currentUser) {
                const guestGate = document.createElement('div');
                guestGate.className = 'km-guest-comment-gate';
                guestGate.setAttribute('role', 'note');
                const gateText = document.createElement('span');
                gateText.textContent = '🔒 คุณกำลังใช้งานในโหมดอ่าน (ผู้เยี่ยมชม) กรุณาเข้าสู่ระบบด้วยบัญชี Google ก่อนแสดงความคิดเห็น';
                const loginBtn = document.createElement('button');
                loginBtn.type = 'button';
                loginBtn.className = 'km-guest-login-btn';
                loginBtn.textContent = 'เข้าสู่ระบบด้วย Google เพื่อแสดงความคิดเห็น';
                loginBtn.addEventListener('click', () => {
                    document.getElementById('googleLoginBtn')?.click();
                });
                guestGate.append(gateText, loginBtn);
                hostEl.append(guestGate);
                return;
            }

            const form = document.createElement('form');
            form.className = 'km-comment-form';
            const submitRow = document.createElement('div');
            submitRow.className = 'km-comment-submit-row';
            const submitBtn = document.createElement('button');
            submitBtn.type = 'submit';
            submitBtn.className = 'km-comment-submit-btn';
            submitBtn.textContent = 'ส่งความคิดเห็น';
            const statusEl = document.createElement('span');
            statusEl.className = 'km-comment-status';
            statusEl.setAttribute('role', 'status');
            submitRow.append(submitBtn, statusEl);
            form.append(replyBar, textarea, submitRow);

            form.addEventListener('submit', async (ev) => {
                ev.preventDefault();
                if (!contentDb || !auth?.currentUser) {
                    statusEl.textContent = 'กรุณาเข้าสู่ระบบก่อนแสดงความคิดเห็น';
                    return;
                }
                const check = validateArticleCommentPayload({
                    body: textarea.value,
                    replyToNumber: replyTarget.number,
                    replyToAuthor: replyTarget.author,
                });
                if (!check.ok) {
                    statusEl.textContent = check.errors[0];
                    return;
                }
                submitBtn.disabled = true;
                statusEl.textContent = 'กำลังบันทึกความคิดเห็น...';
                try {
                    const authorName = String(auth.currentUser.displayName || auth.currentUser.email || 'สมาชิก').slice(0, 120);
                    await addDoc(collection(contentDb, parentCollection, parentId, 'comments'), {
                        ...check.payload,
                        authorUid: auth.currentUser.uid,
                        authorName,
                        isAdmin: Boolean(isVerifiedAdminSession),
                        createdAt: serverTimestamp(),
                    });
                    const updated = await loadComments(parentCollection, parentId, true);
                    renderCommentsSection(parentCollection, parentId, hostEl, updated, summaryEl, summaryLabel);
                } catch {
                    statusEl.textContent = 'ไม่สามารถส่งความคิดเห็นได้ในขณะนี้';
                    submitBtn.disabled = false;
                }
            });
            hostEl.append(form);
        }
        function renderFormattedArticleBody(container, rawText) {
            container.replaceChildren();
            const blocks = parseFormattedBlocks(rawText);
            for (const blk of blocks) {
                const appendInline = (parent, txt) => {
                    for (const seg of parseInlineSegments(txt)) {
                        if (seg.bold) {
                            const b = document.createElement('strong');
                            b.textContent = seg.text;
                            parent.append(b);
                        } else {
                            parent.append(document.createTextNode(seg.text));
                        }
                    }
                };
                if (blk.type === 'heading') {
                    const h = document.createElement('h4');
                    h.className = 'km-rich-heading';
                    h.id = 'sec-' + (container.querySelectorAll('.km-rich-heading').length + 1);
                    h.textContent = blk.text;
                    container.append(h);
                } else if (blk.type === 'callout') {
                    const box = document.createElement('div');
                    box.className = 'km-rich-callout';
                    appendInline(box, blk.text);
                    const clipBtn = document.createElement('button');
                    clipBtn.type = 'button';
                    clipBtn.className = 'km-clip-btn';
                    clipBtn.textContent = '✨ เก็บข้อกฎหมาย';
                    clipBtn.addEventListener('click', () => {
                        let clips = [];
                        try { clips = JSON.parse(localStorage.getItem('lawland_highlights') || '[]') || []; } catch {}
                        const saved = saveHighlightClip(clips, { articleTitle: container.dataset.articleTitle || 'บทความกฎหมาย', quote: blk.text });
                        try { localStorage.setItem('lawland_highlights', JSON.stringify(saved.highlights)); } catch {}
                        showToast(saved.duplicate ? 'เก็บข้อกฎหมายนี้ไว้แล้ว' : 'เก็บลงคลังข้อกฎหมายส่วนตัวแล้ว');
                    });
                    box.append(clipBtn);
                    container.append(box);
                } else if (blk.type === 'list') {
                    const ul = document.createElement('ul');
                    ul.className = 'km-rich-list';
                    for (const item of blk.items) {
                        const li = document.createElement('li');
                        appendInline(li, item);
                        ul.append(li);
                    }
                    container.append(ul);
                } else {
                    const p = document.createElement('p');
                    p.className = 'km-rich-para';
                    appendInline(p, blk.text);
                    container.append(p);
                }
            }
        }
        function copyShareDeepLink(prefix, itemId) {
            const url = window.location.origin + window.location.pathname + '#' + prefix + '=' + encodeURIComponent(itemId || '');
            try {
                if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url);
            } catch {}
            showToast('คัดลอกลิงก์แชร์เรียบร้อยแล้ว');
        }
        function updateModerationBadges() {
            const counts = computeModerationCounts({ articles: kmArticlesCache || [], questions: legalQuestionsCache || [] });
            const reviewDue = findDueForReview(kmArticlesCache || []);
            const totalAdmin = counts.totalAdminAlerts + reviewDue.overdue.length;
            const qaBadge = document.getElementById('qaOpenBadge');
            if (qaBadge) {
                qaBadge.textContent = counts.openQuestions > 0 ? String(counts.openQuestions) : '';
                qaBadge.hidden = counts.openQuestions === 0;
            }
            const admBadge = document.getElementById('adminPendingBadge');
            if (admBadge) {
                admBadge.textContent = totalAdmin > 0 ? String(totalAdmin) : '';
                admBadge.hidden = totalAdmin === 0;
            }
        }
        let kmArticleFeedbackMap = {};
        try {
            kmArticleFeedbackMap = JSON.parse(localStorage.getItem('lawland_article_feedback') || '{}') || {};
        } catch {}

        let kmArticleHubMode = ARTICLE_HUB_MODES.ARTICLES;
        function ensureArticleHubTabs(hostParent) {
            if (!hostParent || document.getElementById('kmArticleHubTabs')) return;
            const bar = document.createElement('div');
            bar.id = 'kmArticleHubTabs';
            bar.className = 'km-hub-segmented';
            bar.setAttribute('role', 'tablist');
            const mkBtn = (mode, label) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'km-hub-tab' + (kmArticleHubMode === mode ? ' active' : '');
                b.dataset.hubMode = mode;
                b.setAttribute('role', 'tab');
                b.setAttribute('aria-selected', String(kmArticleHubMode === mode));
                b.textContent = label;
                b.addEventListener('click', () => {
                    kmArticleHubMode = normalizeArticleHubMode(mode);
                    syncArticleHubMode();
                });
                return b;
            };
            bar.append(
                mkBtn(ARTICLE_HUB_MODES.ARTICLES, '📰 บทความ'),
                mkBtn(ARTICLE_HUB_MODES.TOOLKIT, '🧰 การ์ดสรุป & เช็กลิสต์')
            );
            hostParent.insertBefore(bar, hostParent.firstChild);
        }
        function syncArticleHubMode() {
            const tabs = document.querySelectorAll('#kmArticleHubTabs .km-hub-tab');
            tabs.forEach((btn) => {
                const active = btn.dataset.hubMode === kmArticleHubMode;
                btn.classList.toggle('active', active);
                btn.setAttribute('aria-selected', String(active));
            });
            const toolkit = document.getElementById('kmActionableToolkit');
            const list = document.getElementById('kmArticleList');
            const count = document.getElementById('kmArticleCount');
            const isToolkit = kmArticleHubMode === ARTICLE_HUB_MODES.TOOLKIT;
            if (toolkit) {
                toolkit.hidden = !isToolkit;
                if (isToolkit) toolkit.open = true;
            }
            if (list) list.hidden = isToolkit;
            if (count) count.hidden = isToolkit;
        }

        function renderLearningHub(host) {
            if (!host) return;
            host.textContent = '';
            const stateKey = 'lawland-learning-progress-v1';
            let completedLessons = [];
            try { completedLessons = JSON.parse(localStorage.getItem(stateKey) || '[]'); } catch {}
            let activeTab = 'paths';
            const tabs = document.createElement('div');
            tabs.className = 'km-learning-tabs';
            const content = document.createElement('div');
            const tabDefs = [
                { id: 'paths', label: '🧭 เส้นทางเรียนรู้' },
                { id: 'cases', label: '⚖️ กรณีศึกษาจำลอง' },
                { id: 'glossary', label: '📖 ศัพท์และหลักกฎหมาย' },
            ];
            const renderTab = () => {
                tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.tab === activeTab));
                content.textContent = '';
                if (activeTab === 'paths') {
                    DEFAULT_LEARNING_PATHS.forEach((p) => {
                        const prog = computeLearningPathProgress(p, completedLessons);
                        const card = document.createElement('div');
                        card.className = 'km-learning-card';
                        const head = document.createElement('div');
                        head.className = 'km-learning-head';
                        head.textContent = p.level + ' · ' + p.title + ' (' + prog.completed + '/' + prog.total + ' · ' + prog.percent + '%)';
                        card.append(head);
                        p.lessons.forEach((ls) => {
                            const row = document.createElement('label');
                            row.className = 'km-learning-lesson';
                            const cb = document.createElement('input');
                            cb.type = 'checkbox';
                            cb.checked = completedLessons.includes(ls.id);
                            cb.addEventListener('change', () => {
                                completedLessons = cb.checked
                                    ? [...new Set([...completedLessons, ls.id])]
                                    : completedLessons.filter((x) => x !== ls.id);
                                try { localStorage.setItem(stateKey, JSON.stringify(completedLessons)); } catch {}
                                renderTab();
                            });
                            row.append(cb, document.createTextNode(' ' + ls.title));
                            card.append(row);
                        });
                        content.append(card);
                    });
                } else if (activeTab === 'cases') {
                    DEFAULT_CASE_SCENARIOS.forEach((sc) => {
                        const card = document.createElement('div');
                        card.className = 'km-learning-card';
                        const h = document.createElement('div');
                        h.className = 'km-learning-head';
                        h.textContent = sc.category + ' · ' + sc.title;
                        const facts = document.createElement('p');
                        facts.textContent = sc.facts;
                        const q = document.createElement('p');
                        q.style.fontWeight = '700';
                        q.textContent = sc.question;
                        const result = document.createElement('div');
                        result.className = 'km-case-result';
                        result.hidden = true;
                        sc.options.forEach((opt, idx) => {
                            const btn = document.createElement('button');
                            btn.type = 'button';
                            btn.className = 'km-quiz-opt';
                            btn.textContent = opt;
                            btn.addEventListener('click', () => {
                                result.hidden = false;
                                result.textContent = (idx === sc.correctIndex ? '✅ ถูกต้อง! ' : '💡 แนวคำตอบที่ถูกต้อง: ') + sc.reasoning + ' (' + sc.citation + ')';
                            });
                            card.append(btn);
                        });
                        card.prepend(h, facts, q);
                        card.append(result);
                        content.append(card);
                    });
                } else {
                    const search = document.createElement('input');
                    search.type = 'search';
                    search.className = 'field-input';
                    search.placeholder = 'ค้นหาคำศัพท์หรือหลักกฎหมาย เช่น ครอบครองปรปักษ์, ภาระจำยอม...';
                    const list = document.createElement('div');
                    const renderGloss = () => {
                        list.textContent = '';
                        filterGlossaryEntries(DEFAULT_COMPARATIVE_GLOSSARY, search.value).forEach((g) => {
                            const card = document.createElement('div');
                            card.className = 'km-learning-card';
                            card.innerHTML = '<div class="km-learning-head">' + g.title + '</div>'
                                + '<div class="km-compare-grid"><div><strong>' + g.leftLabel + '</strong><p>' + g.leftText + '</p></div>'
                                + '<div><strong>' + g.rightLabel + '</strong><p>' + g.rightText + '</p></div></div>'
                                + '<div class="km-misconception-ok">💡 ' + g.takeaway + '</div>';
                            list.append(card);
                        });
                    };
                    search.addEventListener('input', renderGloss);
                    renderGloss();
                    content.append(search, list);
                }
            };
            tabDefs.forEach((td) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.dataset.tab = td.id;
                b.className = 'km-learning-tab';
                b.textContent = td.label;
                b.addEventListener('click', () => { activeTab = td.id; renderTab(); });
                tabs.append(b);
            });
            host.append(tabs, content);
            renderTab();
        }
        function renderActionableToolkit(hostParent) {
            ensureArticleHubTabs(hostParent);
            if (!hostParent || document.getElementById('kmActionableToolkit')) {
                syncArticleHubMode();
                return;
            }
            const wrap = document.createElement('details');
            wrap.id = 'kmActionableToolkit';
            wrap.className = 'km-actionable-bar';
            wrap.hidden = kmArticleHubMode !== ARTICLE_HUB_MODES.TOOLKIT;
            const sum = document.createElement('summary');
            sum.textContent = '🃏 การ์ดสรุปสั้น · 📦 ชุดความรู้ · ✅ เช็กลิสต์ · 🧭 ตัวช่วยตัดสินใจ';
            const body = document.createElement('div');
            body.className = 'km-actionable-grid';

            const colSec = document.createElement('div');
            colSec.className = 'km-actionable-col';
            const colHead = document.createElement('strong');
            colHead.textContent = 'ชุดความรู้รวมเล่ม';
            colSec.append(colHead);
            DEFAULT_CURATED_COLLECTIONS.forEach((col) => {
                const c = document.createElement('div');
                c.className = 'km-collection-card';
                const t = document.createElement('div');
                t.className = 'km-collection-title';
                t.textContent = col.title + ' · ' + col.badge;
                c.append(t);
                const ul = document.createElement('ul');
                ul.className = 'km-collection-steps';
                col.steps.forEach((st) => {
                    const li = document.createElement('li');
                    li.textContent = st.label;
                    ul.append(li);
                });
                c.append(ul);
                colSec.append(c);
            });

            const chkSec = document.createElement('div');
            chkSec.className = 'km-actionable-col';
            const chkHead = document.createElement('strong');
            chkHead.textContent = 'เช็กลิสต์ตรวจเอกสารหน้างาน';
            chkSec.append(chkHead);
            DEFAULT_FIELD_CHECKLISTS.forEach((chk) => {
                const c = document.createElement('div');
                c.className = 'km-collection-card';
                const checked = new Set();
                const headRow = document.createElement('div');
                headRow.className = 'km-checklist-head';
                const t = document.createElement('span');
                t.className = 'km-collection-title';
                t.textContent = chk.title;
                const prog = document.createElement('span');
                prog.className = 'km-checklist-progress';
                const updateProg = () => {
                    const p = computeChecklistProgress(chk.items, checked);
                    prog.textContent = p.checked + '/' + p.total + ' (' + p.percent + '%)';
                };
                updateProg();
                headRow.append(t, prog);
                c.append(headRow);
                chk.items.forEach((labelText, idx) => {
                    const lbl = document.createElement('label');
                    lbl.className = 'km-checklist-item';
                    const cb = document.createElement('input');
                    cb.type = 'checkbox';
                    cb.addEventListener('change', () => {
                        if (cb.checked) checked.add(idx); else checked.delete(idx);
                        updateProg();
                    });
                    const sp = document.createElement('span');
                    sp.textContent = labelText;
                    lbl.append(cb, sp);
                    c.append(lbl);
                });
                chkSec.append(c);
            });

            const decSec = document.createElement('div');
            decSec.className = 'km-actionable-col';
            const decHead = document.createElement('strong');
            decHead.textContent = '🧭 ตัวช่วยตัดสินใจทีละคำถาม';
            decSec.append(decHead);
            DEFAULT_DECISION_TREES.forEach((tree) => {
                const box = document.createElement('div');
                box.className = 'km-collection-card km-decision-box';
                const answers = {};
                const renderStep = () => {
                    box.replaceChildren();
                    const t = document.createElement('div');
                    t.className = 'km-collection-title';
                    t.textContent = tree.title;
                    box.append(t);
                    const res = evaluateDecisionStep(tree, answers);
                    if (!res) return;
                    if (res.done) {
                        const v = document.createElement('div');
                        v.className = 'km-decision-verdict';
                        v.textContent = '✓ ' + res.outcome.verdict;
                        const d = document.createElement('p');
                        d.className = 'km-decision-detail';
                        d.textContent = res.outcome.detail;
                        const rst = document.createElement('button');
                        rst.type = 'button';
                        rst.className = 'km-tool-btn';
                        rst.textContent = 'เริ่มถามใหม่';
                        rst.addEventListener('click', () => { delete answers.q1; delete answers.q2; renderStep(); });
                        box.append(v, d, rst);
                    } else {
                        const q = document.createElement('p');
                        q.className = 'km-decision-q';
                        q.textContent = res.question.text;
                        const row = document.createElement('div');
                        row.className = 'km-article-tools';
                        const yes = document.createElement('button');
                        yes.type = 'button';
                        yes.className = 'km-tool-btn';
                        yes.textContent = 'ใช่';
                        yes.addEventListener('click', () => { answers[res.question.id] = true; renderStep(); });
                        const no = document.createElement('button');
                        no.type = 'button';
                        no.className = 'km-tool-btn';
                        no.textContent = 'ไม่ใช่';
                        no.addEventListener('click', () => { answers[res.question.id] = false; renderStep(); });
                        row.append(yes, no);
                        box.append(q, row);
                    }
                };
                renderStep();
                decSec.append(box);
            });
            const qcSec = document.createElement('div');
            qcSec.className = 'km-actionable-col';
            const qcHead = document.createElement('strong');
            qcHead.textContent = '🃏 การ์ดสรุปกฎหมายสั้น (Quick Cards)';
            qcSec.append(qcHead);
            let qcIdx = 0;
            const qcSelect = document.createElement('select');
            qcSelect.id = 'kmQuickCardSelect';
            qcSelect.className = 'km-card-picker-select';
            qcSelect.setAttribute('aria-label', 'เลือกการ์ดสรุปจาก 100 ใบ');
            const qcGroups = new Map();
            DEFAULT_QUICK_CARDS.forEach((c, idx) => {
                const grp = c.series || 'ทั่วไป';
                if (!qcGroups.has(grp)) qcGroups.set(grp, []);
                qcGroups.get(grp).push({ card: c, idx });
            });
            Array.from(qcGroups.entries())
                .sort(([a], [b]) => a.localeCompare(b, 'th'))
                .forEach(([grp, items]) => {
                const og = document.createElement('optgroup');
                og.label = grp;
                items.forEach(({ card: c, idx }) => {
                    const opt = document.createElement('option');
                    opt.value = String(idx);
                    opt.textContent = c.tabLabel || c.headline || c.id;
                    og.append(opt);
                });
                qcSelect.append(og);
            });
            const qcHost = document.createElement('div');
            const renderQc = () => {
                qcHost.replaceChildren();
                const card = DEFAULT_QUICK_CARDS[qcIdx];
                if (!card) return;
                qcSelect.value = String(qcIdx);
                const el = document.createElement('div');
                el.className = 'km-quick-card';
                const top = document.createElement('div');
                top.className = 'km-qc-top';
                const ser = document.createElement('span');
                ser.className = 'km-qc-series';
                ser.textContent = card.series;
                const dots = document.createElement('span');
                dots.className = 'km-qc-dots';
                dots.textContent = DEFAULT_QUICK_CARDS.length <= 10
                    ? DEFAULT_QUICK_CARDS.map((_, i) => (i === qcIdx ? '●' : '○')).join(' ')
                    : `${qcIdx + 1} / ${DEFAULT_QUICK_CARDS.length}`;
                top.append(ser, dots);
                const head = document.createElement('div');
                head.className = 'km-qc-headline';
                head.textContent = card.headline;
                const extraEls = [];
                if (card.question) {
                    const qEl = document.createElement('div');
                    qEl.className = 'km-muted';
                    qEl.style.margin = '4px 0 8px';
                    qEl.textContent = `❓ ${card.question}`;
                    extraEls.push(qEl);
                }
                const ul = document.createElement('ul');
                ul.className = 'km-rich-list';
                card.points.forEach((pt) => {
                    const li = document.createElement('li');
                    li.textContent = pt;
                    ul.append(li);
                });
                const metaEls = [];
                if (card.noteBox || card.source) {
                    const meta = document.createElement('div');
                    meta.className = 'km-muted';
                    meta.style.marginTop = '8px';
                    meta.style.fontSize = '0.85em';
                    meta.textContent = [card.noteBox ? `📌 ${card.noteBox}` : '', card.source || ''].filter(Boolean).join(' · ');
                    metaEls.push(meta);
                }
                const nav = document.createElement('div');
                nav.className = 'km-article-tools';
                const prev = document.createElement('button');
                prev.type = 'button';
                prev.className = 'km-tool-btn';
                prev.textContent = '← ก่อนหน้า';
                prev.addEventListener('click', () => { qcIdx = stepQuickCardIndex(qcIdx, -1, DEFAULT_QUICK_CARDS.length); renderQc(); refreshMisconception(); renderQuiz(); });
                const next = document.createElement('button');
                next.type = 'button';
                next.className = 'km-tool-btn';
                next.textContent = 'ถัดไป →';
                next.addEventListener('click', () => { qcIdx = stepQuickCardIndex(qcIdx, 1, DEFAULT_QUICK_CARDS.length); renderQc(); refreshMisconception(); renderQuiz(); });
                nav.append(prev, next);
                el.append(top, head, ...extraEls, ul, ...metaEls, nav);
                qcHost.append(el);
            };
            qcSelect.addEventListener('change', () => {
                const parsed = Number.parseInt(qcSelect.value, 10);
                if (Number.isInteger(parsed) && parsed >= 0 && parsed < DEFAULT_QUICK_CARDS.length) {
                    qcIdx = parsed;
                    renderQc();
                    refreshMisconception();
                    renderQuiz();
                }
            });
            renderQc();
            qcSec.append(qcSelect, qcHost);
            let activeTopicId = ALL_STUDY_TOPICS[0].id;
            const topicBar = document.createElement('div');
            topicBar.className = 'km-card-picker-bar';
            const prevTopicBtn = document.createElement('button');
            prevTopicBtn.type = 'button';
            prevTopicBtn.className = 'km-card-picker-arrow';
            prevTopicBtn.setAttribute('aria-label', 'การ์ดก่อนหน้า');
            prevTopicBtn.textContent = '‹';
            const topicSelect = document.createElement('select');
            topicSelect.id = 'kmQuickCardTopicSelect';
            topicSelect.className = 'km-card-picker-select';
            topicSelect.setAttribute('aria-label', 'เลือกชื่อการ์ดสรุป');
            groupStudyTopics(ALL_STUDY_TOPICS).forEach(({ group, items }) => {
                const og = document.createElement('optgroup');
                og.label = group;
                items.forEach((tp) => {
                    const opt = document.createElement('option');
                    opt.value = tp.id;
                    opt.textContent = tp.label;
                    og.append(opt);
                });
                topicSelect.append(og);
            });
            const nextTopicBtn = document.createElement('button');
            nextTopicBtn.type = 'button';
            nextTopicBtn.className = 'km-card-picker-arrow';
            nextTopicBtn.setAttribute('aria-label', 'การ์ดถัดไป');
            nextTopicBtn.textContent = '›';
            topicBar.append(prevTopicBtn, topicSelect, nextTopicBtn);
            const applyTopicFilter = () => {
                const bundle = resolveStudyTopicBundle(activeTopicId, {
                    quickCards: DEFAULT_QUICK_CARDS,
                    checklists: DEFAULT_FIELD_CHECKLISTS,
                    collections: DEFAULT_CURATED_COLLECTIONS,
                    decisionTrees: DEFAULT_DECISION_TREES,
                });
                topicSelect.value = bundle.topic.id;
                const qTargetIdx = DEFAULT_QUICK_CARDS.findIndex((q) => q.id === bundle.topic.quickCardId);
                if (qTargetIdx >= 0 && qcIdx !== qTargetIdx) {
                    qcIdx = qTargetIdx;
                    renderQc();
                }
                chkSec.hidden = !bundle.checklist;
                chkSec.querySelectorAll('.km-collection-card').forEach((el, idx) => {
                    const item = DEFAULT_FIELD_CHECKLISTS[idx];
                    el.hidden = !!(bundle.checklist && item && item.id !== bundle.checklist.id);
                });
                colSec.hidden = !bundle.collection;
                colSec.querySelectorAll('.km-collection-card').forEach((el, idx) => {
                    const item = DEFAULT_CURATED_COLLECTIONS[idx];
                    el.hidden = !!(bundle.collection && item && item.id !== bundle.collection.id);
                });
                decSec.hidden = !bundle.decisionTree;
                decSec.querySelectorAll('.km-decision-box').forEach((el, idx) => {
                    const item = DEFAULT_DECISION_TREES[idx];
                    el.hidden = !!(bundle.decisionTree && item && item.id !== bundle.decisionTree.id);
                });
                if (typeof refreshMisconception === 'function') refreshMisconception();
                if (typeof renderQuiz === 'function') renderQuiz();
            };
            const stepTopic = (delta) => {
                const curIdx = Math.max(0, ALL_STUDY_TOPICS.findIndex((t) => t.id === activeTopicId));
                const nextIdx = (curIdx + delta + ALL_STUDY_TOPICS.length) % ALL_STUDY_TOPICS.length;
                activeTopicId = ALL_STUDY_TOPICS[nextIdx].id;
                applyTopicFilter();
            };
            topicSelect.addEventListener('change', () => {
                activeTopicId = topicSelect.value;
                applyTopicFilter();
            });
            prevTopicBtn.addEventListener('click', () => stepTopic(-1));
            nextTopicBtn.addEventListener('click', () => stepTopic(1));
            const miscBox = document.createElement('div');
            miscBox.className = 'km-misconception-box';
            const savedReviewState = readLearningWorkspaceExtras().spacedReview;
            const reviewSummary = summarizeSpacedReview(ALL_STUDY_TOPICS.map((t) => t.id), savedReviewState);
            function refreshMisconception() {
                const mc = DEFAULT_MISCONCEPTIONS[activeTopicId];
                const activeCard = DEFAULT_QUICK_CARDS[qcIdx];
                miscBox.replaceChildren();
                if (mc) {
                    miscBox.hidden = false;
                    const d1 = document.createElement('div');
                    d1.className = 'km-misconception-myth';
                    d1.textContent = '❌ จุดที่มักเข้าใจผิด: ' + mc.myth;
                    const d2 = document.createElement('div');
                    d2.className = 'km-misconception-ok';
                    d2.textContent = '✅ หลักที่ถูกต้อง: ' + mc.fact + ' (' + mc.ref + ')';
                    const d3 = document.createElement('div');
                    d3.className = 'km-review-meta';
                    d3.textContent = '🧠 ทบทวนกันลืม: พร้อมทบทวน ' + reviewSummary.total + ' ใบ';
                    miscBox.append(d1, d2, d3);
                    return;
                }
                if (!activeCard) { miscBox.hidden = true; return; }
                miscBox.hidden = false;
                const d1 = document.createElement('div');
                d1.className = 'km-misconception-ok';
                d1.textContent = '✅ หลักที่ถูกต้อง: ' + (activeCard.headline || '');
                const d2 = document.createElement('div');
                d2.className = 'km-review-meta';
                d2.textContent = '📌 ข้อสังเกต: ' + (activeCard.noteBox || activeCard.note || activeCard.source || '');
                const d3 = document.createElement('div');
                d3.className = 'km-review-meta';
                d3.textContent = '🧠 ทบทวนกันลืม: พร้อมทบทวน ' + reviewSummary.total + ' ใบ';
                miscBox.append(d1, d2, d3);
            }
            refreshMisconception();
            body.append(qcSec, miscBox, chkSec);
            const studioPanel = document.createElement('details');
            studioPanel.id = 'kmQuickCardStudio';
            studioPanel.className = 'km-composer-box';
            const stSum = document.createElement('summary');
            stSum.textContent = '🎴 + สร้างการ์ดสรุปใหม่ในแอป (Quick Card Studio)';
            const stForm = document.createElement('form');
            stForm.className = 'km-composer-form';
            stForm.innerHTML = '<input id="kmStudioTitle" required placeholder="หัวข้อการ์ดสรุป เช่น ภาระจำยอมทางจำเป็น"><input id="kmStudioBadge" required placeholder="เลขมาตรา เช่น ป.พ.พ. ม. 1387"><textarea id="kmStudioPoints" rows="2" required placeholder="ข้อเช็กสีเขียว (1 บรรทัดต่อ 1 ข้อ)"></textarea><input id="kmStudioNote" placeholder="โน้ตจำง่าย (ไม่บังคับ)"><button type="submit" class="km-tool-btn">บันทึกการ์ดสรุป</button>';
            stForm.addEventListener('submit', (ev) => {
                ev.preventDefault();
                const res = validateQuickCardDraft({
                    title: stForm.querySelector('#kmStudioTitle')?.value,
                    badge: stForm.querySelector('#kmStudioBadge')?.value,
                    points: stForm.querySelector('#kmStudioPoints')?.value,
                    note: stForm.querySelector('#kmStudioNote')?.value,
                });
                if (!res.ok) { showToast(res.error); return; }
                showToast('สร้างการ์ดสรุป "' + res.card.title + '" แล้ว');
                stForm.reset();
                studioPanel.open = false;
            });
            studioPanel.append(stSum, stForm);

            const quizPanel = document.createElement('details');
            quizPanel.id = 'kmQuickQuizPanel';
            quizPanel.className = 'km-composer-box';
            const qzSum = document.createElement('summary');
            const qzBody = document.createElement('div');
            const qzSelected = {};
            const buildCategoryQuiz = () => {
                const activeCard = DEFAULT_QUICK_CARDS[qcIdx];
                if (!activeCard || !activeCard.question) return DEFAULT_QUICK_QUIZ;
                const sameSeries = DEFAULT_QUICK_CARDS.filter((c) => c.series === activeCard.series && c.question && c.headline);
                if (!sameSeries.length) return DEFAULT_QUICK_QUIZ;
                const start = Math.max(0, sameSeries.findIndex((c) => c.id === activeCard.id));
                const picked = [];
                for (let i = 0; i < Math.min(3, sameSeries.length); i++) {
                    picked.push(sameSeries[(start + i) % sameSeries.length]);
                }
                const pool = DEFAULT_QUICK_CARDS.filter((c) => c.headline && c.id !== activeCard.id);
                return picked.map((c, idx) => {
                    const distractors = [];
                    for (let k = 0; k < pool.length && distractors.length < 2; k++) {
                        const cand = pool[(idx * 7 + k * 13) % pool.length];
                        if (cand.id !== c.id && cand.headline !== c.headline && !distractors.includes(cand.headline)) {
                            distractors.push(cand.headline);
                        }
                    }
                    const options = [c.headline, ...distractors];
                    const shift = idx % options.length;
                    const rotated = options.slice(shift).concat(options.slice(0, shift));
                    return {
                        id: 'quiz-' + c.id,
                        question: c.question,
                        options: rotated,
                        answerIdx: rotated.indexOf(c.headline),
                        sectionRef: c.sectionBadge || c.badge || c.series || '',
                        explanation: c.noteBox || c.note || c.source || '',
                    };
                });
            };
            function renderQuiz() {
                const activeQuiz = buildCategoryQuiz();
                qzSum.textContent = '🎯 ทวนความรู้จากการ์ดสรุป (' + activeQuiz.length + ' ข้อ)';
                qzBody.replaceChildren();
                const score = evaluateQuizAnswers(activeQuiz, qzSelected);
                const head = document.createElement('div');
                head.className = 'km-quiz-score';
                head.textContent = 'ตอบแล้ว ' + score.answered + '/' + score.total + ' · ถูก ' + score.correct + ' ข้อ (' + score.percent + '%)';
                qzBody.append(head);
                activeQuiz.forEach((q, idx) => {
                    const box = document.createElement('div');
                    box.className = 'km-collection-card';
                    const qt = document.createElement('strong');
                    qt.textContent = (idx + 1) + '. ' + q.question;
                    box.append(qt);
                    q.options.forEach((opt, oIdx) => {
                        const ob = document.createElement('button');
                        ob.type = 'button';
                        ob.className = 'km-tool-btn' + (qzSelected[q.id] === oIdx ? ' active' : '');
                        ob.textContent = opt;
                        ob.addEventListener('click', () => { qzSelected[q.id] = oIdx; renderQuiz(); });
                        box.append(ob);
                    });
                    if (typeof qzSelected[q.id] === 'number') {
                        const exp = document.createElement('p');
                        exp.className = 'km-decision-detail';
                        exp.textContent = (qzSelected[q.id] === q.answerIdx ? '✓ ถูกต้อง · ' : '✕ เฉลย: ') + q.sectionRef + ' — ' + q.explanation;
                        box.append(exp);
                    }
                    qzBody.append(box);
                });
            };
            renderQuiz();
            quizPanel.append(qzSum, qzBody);

            wrap.append(sum, topicBar, body, studioPanel, quizPanel);
            applyTopicFilter();
            const tabBar = document.getElementById('kmArticleHubTabs');
            if (tabBar && tabBar.nextSibling) hostParent.insertBefore(wrap, tabBar.nextSibling);
            else hostParent.insertBefore(wrap, hostParent.firstChild);
            syncArticleHubMode();
        }

        function renderKmArticlesView() {
            const list = document.getElementById('kmArticleList');
            const count = document.getElementById('kmArticleCount');
            if (!list || !count) return;
            // Phase T: การ์ดสรุปและเช็กลิสต์แยกไปอยู่เมนูด้านซ้าย km-quickcards แล้ว
            if (!document.getElementById('kmCompareTriggerBtn') && list.parentElement) {
                const cmpBtn = document.createElement('button');
                cmpBtn.id = 'kmCompareTriggerBtn';
                cmpBtn.type = 'button';
                cmpBtn.className = 'km-tool-btn';
                cmpBtn.textContent = '🔄 เทียบ 2 บทความเคียงข้างกัน';
                cmpBtn.addEventListener('click', () => {
                    const all = kmArticlesCache || [];
                    if (all.length < 2) { showToast('ต้องมีอย่างน้อย 2 บทความเพื่อเปรียบเทียบ'); return; }
                    let modal = document.getElementById('kmCompareModal');
                    if (!modal) {
                        modal = document.createElement('div');
                        modal.id = 'kmCompareModal';
                        modal.className = 'km-compare-grid';
                        list.parentElement.insertBefore(modal, list);
                    }
                    const summary = buildSideBySideComparison(all[0], all[1]);
                    modal.replaceChildren();
                    const note = document.createElement('p');
                    note.textContent = 'กำลังเทียบ: ' + summary.leftTitle + ' vs ' + summary.rightTitle + (summary.sharedTags.length ? ' (แท็กร่วม: ' + summary.sharedTags.join(', ') + ')' : '');
                    modal.append(note);
                });
                list.parentElement.insertBefore(cmpBtn, list);
            }
            const queryText = document.getElementById('kmArticleSearch')?.value || '';
            const kind = document.getElementById('kmArticleKindFilter')?.value || 'all';
            list.replaceChildren();
            if (kmArticlesState === 'loading') {
                count.textContent = 'กำลังโหลดบทความ KM จากฐานข้อมูล...';
                return;
            }
            if (kmArticlesState === 'error') {
                count.textContent = 'ไม่สามารถโหลดคลังบทความ KM ได้ในขณะนี้';
                return;
            }
            const items = filterKnowledgeArticles(kmArticlesCache || [], { kind, query: queryText });
            count.textContent = 'พบ ' + items.length + ' บทความ';
            if (!items.length) {
                const empty = document.createElement('p');
                empty.className = 'text-sm text-gray-600';
                empty.textContent = 'ยังไม่มีบทความที่ตรงกับเงื่อนไขการค้นหา';
                list.append(empty);
                return;
            }
            const fragment = document.createDocumentFragment();
            for (const item of items) {
                const card = document.createElement('details');
                card.className = 'km-article-card';
                const summaryEl = document.createElement('summary');
                const kindBadge = document.createElement('span');
                kindBadge.className = 'km-article-kind';
                kindBadge.textContent = ARTICLE_KIND_LABELS[item.kind] || 'บทความ KM';
                const titleEl = document.createElement('strong');
                titleEl.textContent = String(item.title || 'ไม่มีหัวข้อ');
                const leadEl = document.createElement('p');
                leadEl.className = 'km-article-lead';
                const sumMeta = buildArticleSummaryMeta(item);
                leadEl.textContent = sumMeta.summary;
                const verBadgeInfo = formatVerificationBadge(item);
                if (verBadgeInfo.text) {
                    const vb = document.createElement('span');
                    vb.className = 'km-verified-sticker ' + verBadgeInfo.state;
                    vb.textContent = verBadgeInfo.text;
                    summaryEl.append(kindBadge, vb, titleEl, leadEl);
                } else {
                    summaryEl.append(kindBadge, titleEl, leadEl);
                }
                card.append(summaryEl);

                const headings = extractArticleHeadings(String(item.body || ''));
                if (headings.length) {
                    const tocEl = document.createElement('details');
                    tocEl.className = 'km-article-toc';
                    const tocSum = document.createElement('summary');
                    tocSum.textContent = '📑 สารบัญ (' + headings.length + ')';
                    const tocChips = document.createElement('div');
                    tocChips.className = 'km-toc-chips';
                    for (const hd of headings) {
                        const chipBtn = document.createElement('button');
                        chipBtn.type = 'button';
                        chipBtn.className = 'km-toc-chip';
                        chipBtn.textContent = hd.title;
                        chipBtn.addEventListener('click', () => {
                            const target = card.querySelector('#' + hd.id);
                            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        });
                        tocChips.append(chipBtn);
                    }
                    tocEl.append(tocSum, tocChips);
                    card.append(tocEl);
                }

                const bodyEl = document.createElement('div');
                bodyEl.className = 'km-article-body';
                bodyEl.dataset.articleTitle = String(item.title || 'บทความกฎหมาย');
                renderFormattedArticleBody(bodyEl, String(item.body || ''));
                card.append(bodyEl);

                const toolRow = document.createElement('div');
                toolRow.className = 'km-article-tools';
                const citeBtn = document.createElement('button');
                citeBtn.type = 'button';
                citeBtn.className = 'km-tool-btn';
                citeBtn.textContent = '📋 อ้างอิง';
                citeBtn.addEventListener('click', () => {
                    const citeText = buildCleanCitation({
                        title: item.title,
                        category: ARTICLE_KIND_LABELS[item.kind] || 'บทความ',
                        url: window.location.origin + window.location.pathname + '#article=' + encodeURIComponent(item.id || ''),
                    });
                    try { if (navigator.clipboard?.writeText) navigator.clipboard.writeText(citeText); } catch {}
                    showToast('คัดลอกอ้างอิงแล้ว');
                });
                const shareBtn = document.createElement('button');
                shareBtn.type = 'button';
                shareBtn.className = 'km-tool-btn';
                shareBtn.textContent = '🔗 แชร์';
                shareBtn.addEventListener('click', () => copyShareDeepLink('article', item.id));
                const printBtn = document.createElement('button');
                printBtn.type = 'button';
                printBtn.className = 'km-tool-btn';
                printBtn.textContent = '🖨️ พิมพ์';
                printBtn.addEventListener('click', () => window.print());
                const focusBtn = document.createElement('button');
                focusBtn.type = 'button';
                focusBtn.className = 'km-tool-btn';
                focusBtn.textContent = '⛶ โฟกัส';
                focusBtn.addEventListener('click', () => toggleReadingFocusMode());
                toolRow.append(citeBtn, shareBtn, printBtn, focusBtn);
                card.append(toolRow);

                if (Array.isArray(item.tags) && item.tags.length) {
                    const tagsWrap = document.createElement('div');
                    tagsWrap.className = 'km-article-tags';
                    for (const tag of item.tags) {
                        const chip = document.createElement('span');
                        chip.className = 'km-article-tag';
                        chip.textContent = '#' + String(tag);
                        tagsWrap.append(chip);
                    }
                    card.append(tagsWrap);
                }

                const refUrl = safeExternalUrl(item.relatedDocUrl);
                if (refUrl) {
                    const refBtn = document.createElement('button');
                    refBtn.type = 'button';
                    refBtn.className = 'km-article-ref-btn';
                    refBtn.textContent = 'เปิดเอกสารอ้างอิงฉบับเต็ม';
                    refBtn.addEventListener('click', () => openDocumentViewer(item.title || 'เอกสารอ้างอิง', refUrl));
                    card.append(refBtn);
                }

                const relatedList = findRelatedKnowledge(item, { articles: kmArticlesCache || [] }, 3);
                if (relatedList.length) {
                    const relWrap = document.createElement('div');
                    relWrap.className = 'km-related-strip';
                    const relLbl = document.createElement('span');
                    relLbl.className = 'km-related-label';
                    relLbl.textContent = '🔗 ที่เกี่ยวข้อง:';
                    relWrap.append(relLbl);
                    for (const rel of relatedList) {
                        const rChip = document.createElement('button');
                        rChip.type = 'button';
                        rChip.className = 'km-toc-chip';
                        rChip.textContent = rel.title;
                        rChip.addEventListener('click', () => {
                            const inp = document.getElementById('kmArticleSearch');
                            if (inp) { inp.value = rel.title; renderKmArticlesView(); }
                        });
                        relWrap.append(rChip);
                    }
                    card.append(relWrap);
                }

                if (Array.isArray(item.versions) && item.versions.length) {
                    const hist = document.createElement('details');
                    hist.className = 'km-version-history';
                    const hSum = document.createElement('summary');
                    hSum.textContent = '🕒 ประวัติแก้ไข (' + item.versions.length + ')';
                    const hList = document.createElement('div');
                    hList.className = 'km-version-list';
                    item.versions.slice().reverse().forEach((v) => {
                        const row = document.createElement('div');
                        row.className = 'km-version-row';
                        const meta = document.createElement('div');
                        meta.className = 'km-version-meta';
                        meta.textContent = (v.editedAt || '') + ' · ' + (v.editorName || 'ผู้ดูแลระบบ') + ' — ' + (v.note || 'ปรับปรุงเนื้อหา');
                        row.append(meta);
                        const diffLines = computeLineDiff(v.body || '', item.body || '').filter((d) => d.type !== 'same').slice(0, 4);
                        for (const dl of diffLines) {
                            const ln = document.createElement('div');
                            ln.className = dl.type === 'added' ? 'km-diff-added' : 'km-diff-removed';
                            ln.textContent = (dl.type === 'added' ? '+ ' : '- ') + dl.text;
                            row.append(ln);
                        }
                        hList.append(row);
                    });
                    hist.append(hSum, hList);
                    card.append(hist);
                }

                if (item.id) {
                    const fbBar = document.createElement('div');
                    fbBar.className = 'km-feedback-bar';
                    const fbLabel = document.createElement('span');
                    fbLabel.textContent = 'ช่วยแก้ปัญหาได้ไหม?';
                    const curFb = kmArticleFeedbackMap[item.id] || { helpful: 0, needsMore: 0 };
                    const yesBtn = document.createElement('button');
                    yesBtn.type = 'button';
                    yesBtn.className = 'km-tool-btn';
                    yesBtn.textContent = '👍 ใช่ (' + (curFb.helpful || 0) + ')';
                    const noBtn = document.createElement('button');
                    noBtn.type = 'button';
                    noBtn.className = 'km-tool-btn';
                    noBtn.textContent = '📝 ยังไม่ครบ (' + (curFb.needsMore || 0) + ')';
                    const handleVote = (vote) => {
                        const res = recordArticleFeedback(kmArticleFeedbackMap, item.id, vote);
                        kmArticleFeedbackMap = res.map;
                        try { localStorage.setItem('lawland_article_feedback', JSON.stringify(kmArticleFeedbackMap)); } catch {}
                        yesBtn.textContent = '👍 ใช่ (' + res.stats.helpful + ')';
                        noBtn.textContent = '📝 ยังไม่ครบ (' + res.stats.needsMore + ')';
                        showToast('บันทึกผลประเมินบทความแล้ว');
                    };
                    yesBtn.addEventListener('click', () => handleVote('helpful'));
                    noBtn.addEventListener('click', () => handleVote('needs_more'));
                    fbBar.append(fbLabel, yesBtn, noBtn);
                    card.append(fbBar);

                    const commentsBox = document.createElement('details');
                    commentsBox.className = 'km-article-comments';
                    commentsBox.dataset.articleId = item.id;
                    const commentsSummary = document.createElement('summary');
                    commentsSummary.className = 'km-comments-toggle';
                    commentsSummary.textContent = '💬 ความคิดเห็นต่อบทความ (คลิกเพื่อดู / แสดงความเห็น)';
                    const commentsHost = document.createElement('div');
                    commentsHost.className = 'km-comments-body';
                    const placeholder = document.createElement('p');
                    placeholder.className = 'km-comments-empty';
                    placeholder.textContent = 'กำลังโหลดความคิดเห็น...';
                    commentsHost.append(placeholder);
                    commentsBox.append(commentsSummary, commentsHost);
                    card.append(commentsBox);
                    let commentsLoaded = false;
                    commentsBox.addEventListener('toggle', async () => {
                        if (!commentsBox.open || commentsLoaded) return;
                        commentsLoaded = true;
                        const comments = await loadArticleComments(item.id);
                        renderArticleCommentsSection(item.id, commentsHost, comments, commentsSummary);
                    });
                }
                fragment.append(card);
            }
            list.append(fragment);
        }
        const recordedTelemetryQueries = new Set();
        let telemetryTimer = null;
        function recordKmSearchTelemetry(rawQuery, resultCount) {
            if (!contentDb || !auth?.currentUser) return;
            const q = normalizeTelemetryQuery(rawQuery);
            if (q.length < 2) return;
            const key = q.toLocaleLowerCase('th') + ':' + (resultCount === 0 ? '0' : '1');
            if (recordedTelemetryQueries.has(key)) return;
            if (telemetryTimer !== null) clearTimeout(telemetryTimer);
            const session = authSessionGeneration;
            telemetryTimer = setTimeout(() => {
                telemetryTimer = null;
                if (session !== authSessionGeneration || !auth?.currentUser || !contentDb) return;
                recordedTelemetryQueries.add(key);
                void addDoc(collection(contentDb, 'kmSearchTelemetry'), {
                    query: q,
                    resultCount: Math.max(0, Math.min(5000, Math.floor(Number(resultCount) || 0))),
                    createdAt: serverTimestamp(),
                }).catch(() => {});
            }, 1200);
        }
        async function runKmLegalAssistant() {
            const input = document.getElementById('kmAiQuestion');
            const btn = document.getElementById('kmAiAskBtn');
            const statusEl = document.getElementById('kmAiStatus');
            const answerEl = document.getElementById('kmAiAnswer');
            const citationsEl = document.getElementById('kmAiCitations');
            if (!input || !statusEl || !answerEl || !citationsEl) return;
            const question = normalizeTelemetryQuery(input.value);
            if (!question) {
                statusEl.textContent = 'กรุณาพิมพ์คำถามหรือคำสำคัญทางกฎหมายก่อนค้นหา';
                return;
            }
            const session = authSessionGeneration;
            if (btn) btn.disabled = true;
            statusEl.textContent = 'กำลังค้นหาเอกสารและบทความ KM ที่เกี่ยวข้อง...';
            answerEl.textContent = '';
            citationsEl.replaceChildren();
            try {
                if (firebaseSearchLoadState === 'pending') await loadFirebaseSearchDocuments();
                if (kmArticlesState === 'idle') await loadPublishedKmArticles(session);
                if (session !== authSessionGeneration) return;

                const sheetDocs = [];
                for (const [subId, docs] of Object.entries(documentData)) {
                    for (const d of docs) {
                        sheetDocs.push({ title: d.docName, url: d.docUrl, category: subId, status: 'published', legalStatus: 'active' });
                    }
                }
                const matches = retrieveGroundedContext(question, {
                    documents: [...firebaseSearchDocuments, ...sheetDocs],
                    articles: kmArticlesCache || [],
                    maxItems: 6,
                });
                recordKmSearchTelemetry(question, matches.length);

                let finalAnswer = '';
                const endpoint = typeof window.LAWLAND_AI_ENDPOINT === 'string' && /^https:\/\//i.test(window.LAWLAND_AI_ENDPOINT)
                    ? window.LAWLAND_AI_ENDPOINT : '';
                // Phase AN: Real external AI API access is strictly restricted to verified Admin users only
                if (verifiedAdmin && endpoint && matches.length > 0 && auth?.currentUser) {
                    try {
                        const adminToken = await auth.currentUser.getIdTokenResult(true);
                        if (adminToken?.claims?.admin === true) {
                            const controller = new AbortController();
                            const timer = setTimeout(() => controller.abort(), 15000);
                            const resp = await fetch(endpoint, {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                    'Authorization': 'Bearer ' + adminToken.token,
                                },
                                body: JSON.stringify(buildLegalAiPromptPayload(question, matches)),
                                signal: controller.signal,
                            });
                            clearTimeout(timer);
                            if (resp.ok) {
                                const json = await resp.json();
                                if (typeof json?.answer === 'string' && json.answer.trim()) {
                                    finalAnswer = json.answer.trim() + '\n\n' + LEGAL_AI_DISCLAIMER;
                                }
                            }
                        }
                    } catch { /* fallback cleanly to local grounded synthesis */ }
                }
                if (!finalAnswer) {
                    finalAnswer = composeLocalGroundedAnswer(question, matches).answer;
                }
                if (session !== authSessionGeneration) return;
                statusEl.textContent = matches.length ? 'พบแหล่งอ้างอิงที่เกี่ยวข้อง ' + matches.length + ' รายการ' : 'ไม่พบเอกสารที่ตรงกับคำถามในข้อมูลที่โหลดอยู่';
                answerEl.textContent = finalAnswer;

                const frag = document.createDocumentFragment();
                for (const m of matches) {
                    const url = safeExternalUrl(m.url);
                    if (!url) continue;
                    const itemBtn = document.createElement('button');
                    itemBtn.type = 'button';
                    itemBtn.className = 'km-ai-citation-btn';
                    itemBtn.textContent = (m.sourceType === 'article' ? 'บทความ: ' : 'เอกสาร: ') + m.title;
                    itemBtn.addEventListener('click', () => openDocumentViewer(m.title, url));
                    frag.append(itemBtn);
                }
                citationsEl.append(frag);
            } finally {
                if (btn) btn.disabled = false;
            }
        }
        function readerEntry(name, link) {
            const url = safeExternalUrl(link);
            return url ? { name: String(name || 'เอกสาร').slice(0, 180), url } : null;
        }
        function updateReaderHistory(name, link) {
            const entry = readerEntry(name, link);
            if (!entry) return;
            const state = readReaderState();
            state.recent = [entry, ...state.recent.filter(item => item.url !== entry.url)].slice(0, 12);
            writeReaderState(state);
        }
        function renderReaderWorkspace() {
            const contentId = historyStack[historyStack.length - 1];
            if (contentId !== 'reader-recent' && contentId !== 'reader-later') return;
            const state = readReaderState();
            const entries = contentId === 'reader-recent' ? state.recent : state.later;
            const list = document.getElementById('readerLibraryList');
            if (!list) return;
            const search = document.getElementById('readerLibrarySearch');
            const query = search?.value || '';
            const matches = entries.filter(entry => safeExternalUrl(entry.url) && matchesSearchTerms(entry.name, query));
            list.replaceChildren();
            const count = document.getElementById('readerLibraryCount');
            if (count) count.textContent = 'พบ ' + matches.length + ' จาก ' + entries.length + ' รายการ';
            if (!matches.length) {
                const empty = document.createElement('p');
                empty.textContent = query ? 'ไม่พบเอกสารที่ตรงกับคำค้นหา' : 'ยังไม่มีเอกสารในรายการนี้';
                list.append(empty);
            }
            matches.forEach(entry => {
                const row = document.createElement('div');
                row.className = 'reader-library-row';
                const name = document.createElement('span');
                name.textContent = entry.name;
                const read = document.createElement('button');
                read.type = 'button';
                read.textContent = 'อ่าน';
                read.addEventListener('click', () => openDocumentViewer(entry.name, entry.url));
                const remove = document.createElement('button');
                remove.type = 'button';
                remove.textContent = 'นำออกจากรายการ';
                remove.setAttribute('aria-label', 'นำ ' + entry.name + ' ออกจากรายการ');
                remove.addEventListener('click', () => {
                    const updated = readReaderState();
                    const key = contentId === 'reader-recent' ? 'recent' : 'later';
                    updated[key] = updated[key].filter(item => item.url !== entry.url);
                    if (!writeReaderState(updated)) {
                        showMessage('ไม่สามารถบันทึกการเปลี่ยนแปลงได้', 'error');
                        return;
                    }
                    renderReaderWorkspace();
                });
                row.append(name, read, remove);
                list.append(row);
            });
        }
        function updateReaderSaveButton() {
            const saved = currentReaderDocument && readReaderState().later.some(item => item.url === currentReaderDocument.url);
            document.getElementById('readerSaveLater').textContent = saved ? 'นำออกจากอ่านภายหลัง' : 'อ่านภายหลัง';
        }
        let readerCompareSearchGeneration = 0;
        function readerLibraryEntries() {
            const entries = [...readReaderState().recent];
            Object.values(documentData).forEach(docs => {
                if (!Array.isArray(docs)) return;
                docs.forEach(doc => {
                    const entry = readerEntry(doc.docName, doc.docUrl);
                    if (entry) entries.push(entry);
                });
            });
            const unique = new Map();
            entries.forEach(entry => {
                if (entry.url !== currentReaderDocument?.url && !unique.has(entry.url)) unique.set(entry.url, entry);
            });
            return [...unique.values()];
        }
        function populateReaderCompare() {
            const select = document.getElementById('readerCompareSelect');
            const query = document.getElementById('readerCompareSearch').value.trim();
            const entries = readerLibraryEntries().filter(item => matchesSearchTerms(item.name, query)).slice(0, 100);
            const previous = select.value;
            select.replaceChildren();
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = query ? 'เลือกจากผลการค้นหา' : 'เลือกเอกสารที่เคยเปิดหรือโหลดแล้ว';
            select.append(placeholder);
            entries.forEach(entry => {
                const option = document.createElement('option');
                option.value = entry.url;
                option.textContent = entry.name;
                select.append(option);
            });
            if (entries.some(entry => entry.url === previous)) select.value = previous;
            document.getElementById('readerCompareStatus').textContent = query
                ? 'พบ ' + entries.length + ' รายการจากข้อมูลที่โหลดแล้ว (สูงสุด 100 รายการ)'
                : 'มีเอกสารให้เลือก ' + entries.length + ' รายการ';
        }
        async function searchReaderCompareLibrary() {
            const button = document.getElementById('readerCompareSearchButton');
            const status = document.getElementById('readerCompareStatus');
            const generation = ++readerCompareSearchGeneration;
            const session = authSessionGeneration;
            button.disabled = true;
            status.textContent = 'กำลังค้นหาจากคลังเอกสาร...';
            let failures = 0;
            try {
                const menuIds = [...new Set(mainMenuData.map(item => item.menuId).filter(id =>
                    typeof id === 'string' && id && id !== 'settings' && id !== 'about'))];
                for (const menuId of menuIds) {
                    if (generation !== readerCompareSearchGeneration || session !== authSessionGeneration || !documentViewer.open) return;
                    const sheet = 'docs_' + menuId;
                    if (loadedDocumentSheets.has(sheet)) continue;
                    try {
                        const docs = await fetchData(sheet);
                        if (generation !== readerCompareSearchGeneration || session !== authSessionGeneration || !documentViewer.open) return;
                        loadedDocumentSheets.add(sheet);
                        docs.forEach(doc => {
                            if (!doc || typeof doc !== 'object' || typeof doc.parentSubMenuId !== 'string' || !doc.parentSubMenuId) return;
                            if (!documentData[doc.parentSubMenuId]) documentData[doc.parentSubMenuId] = [];
                            documentData[doc.parentSubMenuId].push(doc);
                        });
                    } catch { failures++; }
                }
                if (generation !== readerCompareSearchGeneration || session !== authSessionGeneration || !documentViewer.open) return;
                populateReaderCompare();
                status.textContent += failures ? ' · บางหมวดโหลดไม่สำเร็จ (' + failures + ' หมวด)' : ' · ค้นหาทั้งคลังเรียบร้อย';
            } finally {
                if (generation === readerCompareSearchGeneration) button.disabled = false;
            }
        }

        let readerResearchGeneration = 0;
        function readerResearchMatches(query) {
            const words = String(query || '').trim().toLocaleLowerCase('th').split(/\s+/).filter(Boolean);
            if (!words.length) return [];
            const source = readerLibraryEntries();
            return source.map(entry => ({
                ...entry,
                score: words.reduce((sum, word) => sum + (entry.name.toLocaleLowerCase('th').includes(word) ? 1 : 0), 0)
            })).filter(entry => entry.score === words.length)
                .sort((a, b) => a.name.localeCompare(b.name, 'th')).slice(0, 30);
        }
        function renderReaderResearch() {
            const root = document.getElementById('readerResearchResults');
            const query = document.getElementById('readerResearchQuery').value;
            const matches = readerResearchMatches(query);
            root.replaceChildren();
            const status = document.getElementById('readerResearchStatus');
            status.textContent = query.trim() ? 'พบ ' + matches.length + ' รายการจากชื่อเอกสารที่โหลดแล้ว (แสดงสูงสุด 30)' : 'พิมพ์คำค้นเพื่อค้นหาเอกสารที่เกี่ยวข้อง';
            matches.forEach(entry => {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = entry.name;
                button.title = 'เปิดเอกสารที่เกี่ยวข้อง: ' + entry.name;
                button.addEventListener('click', () => openDocumentViewer(entry.name, entry.url));
                root.append(button);
            });
        }
        async function searchReaderResearchAll() {
            const generation = ++readerResearchGeneration;
            const session = authSessionGeneration;
            const button = document.getElementById('readerResearchSearch');
            button.disabled = true;
            document.getElementById('readerResearchStatus').textContent = 'กำลังโหลดรายการเอกสารจากคลัง...';
            let failures = 0;
            try {
                const ids = [...new Set(mainMenuData.map(item => item.menuId).filter(id =>
                    typeof id === 'string' && id && id !== 'settings' && id !== 'about'))];
                for (const id of ids) {
                    if (generation !== readerResearchGeneration || session !== authSessionGeneration || !documentViewer.open) return;
                    const sheet = 'docs_' + id;
                    if (loadedDocumentSheets.has(sheet)) continue;
                    try {
                        const docs = await fetchData(sheet);
                        if (generation !== readerResearchGeneration || session !== authSessionGeneration || !documentViewer.open) return;
                        loadedDocumentSheets.add(sheet);
                        docs.forEach(doc => {
                            if (!doc || typeof doc !== 'object' || typeof doc.parentSubMenuId !== 'string' || !doc.parentSubMenuId) return;
                            if (!documentData[doc.parentSubMenuId]) documentData[doc.parentSubMenuId] = [];
                            documentData[doc.parentSubMenuId].push(doc);
                        });
                    } catch { failures++; }
                }
                if (generation !== readerResearchGeneration || session !== authSessionGeneration || !documentViewer.open) return;
                renderReaderResearch();
                if (failures) document.getElementById('readerResearchStatus').textContent += ' · โหลดไม่สำเร็จ ' + failures + ' หมวด';
            } finally {
                if (generation === readerResearchGeneration) button.disabled = false;
            }
        }
        function renderSupersededBannerIfNeeded(docMeta) {
            const existing = document.getElementById('kmSupersedeBanner');
            if (existing) existing.remove();
            const target = resolveSupersededTarget(docMeta, []);
            if (!target) return;
            const viewerHead = document.querySelector('#documentViewer .document-viewer-header');
            if (!viewerHead) return;
            const bar = document.createElement('div');
            bar.id = 'kmSupersedeBanner';
            bar.className = 'km-supersede-banner';
            const txt = document.createElement('span');
            txt.textContent = target.status === 'repealed' ? '🔄 เอกสารฉบับนี้ยกเลิกแล้ว — มีฉบับใหม่แทนที่' : '🔄 เอกสารฉบับนี้มีการแก้ไขเพิ่มเติม';
            const jump = document.createElement('button');
            jump.type = 'button';
            jump.className = 'km-tool-btn';
            jump.textContent = 'เปิดฉบับปัจจุบัน →';
            jump.addEventListener('click', () => {
                if (target.targetUrl) openDocumentViewer(target.targetTitle, target.targetUrl);
            });
            bar.append(txt, jump);
            viewerHead.insertAdjacentElement('afterend', bar);
        }

        function renderDocumentLifecycleInsights(docMeta) {
            const timeline = buildAmendmentTimeline(docMeta);
            const citedBy = findCitedByReferences(docMeta, { articles: kmArticlesCache || [], questions: legalQuestionsCache || [] });
            return { timeline, citedBy };
        }

        function openDocumentViewer(name, link) {
            const safeUrl = safeExternalUrl(link);
            if (!safeUrl) {
                showMessage('ลิงก์เอกสารไม่ถูกต้องหรือไม่รองรับ', 'error');
                return;
            }
            const dialog = document.getElementById('documentViewer');
            const frame = document.getElementById('documentViewerFrame');
            document.getElementById('documentViewerTitle').textContent = name || 'อ่านเอกสาร';
            document.getElementById('documentViewerExternal').href = safeUrl;
            currentReaderDocument = readerEntry(name, safeUrl);
            updateReaderHistory(name, safeUrl);
            updateReaderSaveButton();
            document.getElementById('readerNote').value = String(readReaderState().notes[safeUrl] || '');
            document.getElementById('readerNoteStatus').textContent = '';
            document.getElementById('readerComparePane').hidden = true;
            document.getElementById('readerCompareFrame').removeAttribute('src');
            document.getElementById('readerCompareSearch').value = '';
            populateReaderCompare();
            frame.src = documentEmbedUrl(safeUrl);
            dialog.showModal();
            document.getElementById('readerResearchQuery').value = '';
            document.querySelector('.reader-research').open = false;
            renderReaderResearch();
            renderReaderWorkspace();
            const readerCommentsBox = document.getElementById('readerCommentsBox');
            const readerCommentsSummary = document.getElementById('readerCommentsSummary');
            const readerCommentsHost = document.getElementById('readerCommentsHost');
            if (readerCommentsBox && readerCommentsSummary && readerCommentsHost) {
                readerCommentsBox.open = false;
                readerCommentsBox.dataset.docKey = documentCommentKey(safeUrl);
                readerCommentsBox.dataset.loadedKey = '';
                readerCommentsSummary.textContent = '💬 ความคิดเห็นต่อเอกสาร (คลิกเพื่อดู / แสดงความเห็น)';
                const placeholder = document.createElement('p');
                placeholder.className = 'km-comments-empty';
                placeholder.textContent = 'กำลังโหลดความคิดเห็น...';
                readerCommentsHost.replaceChildren(placeholder);
            }
        }

        const readerCommentsBox = document.getElementById('readerCommentsBox');
        if (readerCommentsBox) {
            readerCommentsBox.addEventListener('toggle', async () => {
                const docKey = readerCommentsBox.dataset.docKey || '';
                if (!readerCommentsBox.open || !docKey || readerCommentsBox.dataset.loadedKey === docKey) return;
                readerCommentsBox.dataset.loadedKey = docKey;
                const readerCommentsSummary = document.getElementById('readerCommentsSummary');
                const readerCommentsHost = document.getElementById('readerCommentsHost');
                const comments = await loadComments('documentComments', docKey);
                if (readerCommentsBox.dataset.docKey !== docKey) return;
                renderCommentsSection('documentComments', docKey, readerCommentsHost, comments, readerCommentsSummary, '💬 ความคิดเห็นต่อเอกสาร');
            });
        }

        const documentViewer = document.getElementById('documentViewer');
        documentViewer.addEventListener('close', () => {
            // Stop embedded PDF loading and release document resources on all
            // close paths, including the close button and the Escape key.
            document.getElementById('documentViewerFrame').removeAttribute('src');
            document.getElementById('readerCompareFrame').removeAttribute('src');
            document.getElementById('readerComparePane').hidden = true;
            currentReaderDocument = null;
        });
        document.getElementById('documentViewerClose').addEventListener('click', () => documentViewer.close());
        document.getElementById('readerSaveLater').addEventListener('click', () => {
            if (!currentReaderDocument) return;
            const state = readReaderState();
            const existing = state.later.some(item => item.url === currentReaderDocument.url);
            state.later = existing ? state.later.filter(item => item.url !== currentReaderDocument.url) : [currentReaderDocument, ...state.later].slice(0, 30);
            if (!writeReaderState(state)) document.getElementById('readerNoteStatus').textContent = 'ไม่สามารถบันทึกในเบราว์เซอร์ได้';
            updateReaderSaveButton();
            renderReaderWorkspace();
        });
        document.getElementById('readerCompare').addEventListener('click', () => {
            const pane = document.getElementById('readerComparePane');
            pane.hidden = !pane.hidden;
            if (pane.hidden) document.getElementById('readerCompareFrame').removeAttribute('src');
            else populateReaderCompare();
        });
        document.getElementById('readerCompareSearch').addEventListener('input', populateReaderCompare);
        document.getElementById('readerCompareSearch').addEventListener('keydown', event => {
            if (event.key === 'Enter') { event.preventDefault(); searchReaderCompareLibrary(); }
        });
        document.getElementById('readerCompareSearchButton').addEventListener('click', searchReaderCompareLibrary);
        document.getElementById('readerCompareSelect').addEventListener('change', event => {
            const url = safeExternalUrl(event.target.value);
            const frame = document.getElementById('readerCompareFrame');
            if (url) frame.src = documentEmbedUrl(url);
            else frame.removeAttribute('src');
        });
        document.getElementById('readerResearchQuery').addEventListener('input', renderReaderResearch);
        document.getElementById('readerResearchQuery').addEventListener('keydown', event => {
            if (event.key === 'Enter') { event.preventDefault(); searchReaderResearchAll(); }
        });
        document.getElementById('readerResearchSearch').addEventListener('click', searchReaderResearchAll);
        document.getElementById('readerSaveNote').addEventListener('click', () => {
            if (!currentReaderDocument) return;
            const state = readReaderState();
            const value = document.getElementById('readerNote').value.slice(0, 3000);
            if (value.trim()) state.notes[currentReaderDocument.url] = value;
            else delete state.notes[currentReaderDocument.url];
            document.getElementById('readerNoteStatus').textContent = writeReaderState(state) ? 'บันทึกแล้ว' : 'ไม่สามารถบันทึกในเบราว์เซอร์ได้';
        });
        documentViewer.addEventListener('close', () => {
            readerCompareSearchGeneration++;
            readerResearchGeneration++;
            document.getElementById('readerResearchSearch').disabled = false;
            document.getElementById('readerCompareSearchButton').disabled = false;
            document.getElementById('documentViewerFrame').removeAttribute('src');
            document.getElementById('readerCompareFrame').removeAttribute('src');
            currentReaderDocument = null;
            document.getElementById('documentViewerExternal').removeAttribute('href');
        });

        // Search document metadata across every already-loaded sheet. Google Drive
        // PDF contents are not available for cross-origin full-text indexing.
        let firebaseSearchDocuments = [];
        let firebaseSearchLoadState = 'pending';
        let firebaseSearchPromise = null;
        let firebaseSearchCursor = null;
        let firebaseSearchFinished = false;
        const firebaseSearchPageSize = 50;
        async function loadFirebaseSearchDocuments() {
            if (!contentDb || firebaseSearchPromise || firebaseSearchFinished) return firebaseSearchPromise;
            const session = authSessionGeneration;
            const uid = auth.currentUser?.uid;
            firebaseSearchLoadState = 'loading';
            firebaseSearchPromise = (async () => {
                try {
                    const constraints = [where('status', '==', 'published'), limit(firebaseSearchPageSize)];
                    if (firebaseSearchCursor) constraints.push(startAfter(firebaseSearchCursor));
                    const snapshot = await getDocs(query(collection(contentDb, 'managedDocuments'), ...constraints));
                    if (session !== authSessionGeneration || auth.currentUser?.uid !== uid) return;
                    firebaseSearchDocuments.push(...snapshot.docs.map(item => item.data()).filter(item => item.status === 'published'));
                    if (!snapshot.empty) firebaseSearchCursor = snapshot.docs[snapshot.docs.length - 1];
                    firebaseSearchFinished = snapshot.size < firebaseSearchPageSize;
                    firebaseSearchLoadState = 'ready';
                } catch {
                    if (session === authSessionGeneration) firebaseSearchLoadState = 'error';
                } finally {
                    firebaseSearchPromise = null;
                    if (session === authSessionGeneration && document.getElementById('globalDocumentSearch')) renderGlobalDocumentSearch();
                }
            })();
            return firebaseSearchPromise;
        }
        // Reuse published-only cursor; cap automatic reads to four batches per navigation.
        async function loadMenuPublishedDocuments(session,batches=4){
            if(!contentDb)return;
            for(let n=0;n<batches&&!firebaseSearchFinished;n++){
                if(session!==authSessionGeneration)return;
                if(firebaseSearchPromise)await firebaseSearchPromise;
                else await loadFirebaseSearchDocuments();
                if(firebaseSearchLoadState==='error'||session!==authSessionGeneration)return;
            }
        }
        function mergedCategoryDocuments(subId){
            const sheets=documentData[subId]||[];
            const firebase=firebaseSearchDocuments.filter(x=>x.status==='published'&&x.category===subId&&safeExternalUrl(x.url)).map(x=>({docName:x.title,docUrl:x.url}));
            const seen=new Set(sheets.map(x=>safeExternalUrl(x.docUrl)));
            return sheets.concat(firebase.filter(x=>{const url=safeExternalUrl(x.docUrl);if(seen.has(url))return false;seen.add(url);return true}));
        }
        function renderGlobalDocumentSearch() {
            const input = document.getElementById('globalDocumentSearch');
            const list = document.getElementById('globalDocumentResults');
            const count = document.getElementById('globalDocumentCount');
            if (!input || !list || !count) return;
            const query = input.value.trim();
            const totalSheets = new Set(mainMenuData.map(item => item.menuId)
                .filter(id => typeof id === 'string' && id && id !== 'settings' && id !== 'about')).size;
            const readySheets = [...loadedDocumentSheets].filter(name => name.startsWith('docs_')).length;
            list.replaceChildren();
            const retry = document.getElementById('retryGlobalSearch');
            if (retry) retry.hidden = globalSearchFailedSheets.size === 0;
            const moreFirebase = document.getElementById('loadMoreFirebaseSearch');
            if (moreFirebase) {
                moreFirebase.hidden = firebaseSearchFinished || !contentDb;
                moreFirebase.disabled = firebaseSearchLoadState === 'loading';
            }
            if (firebaseSearchLoadState === 'pending') void loadFirebaseSearchDocuments();
            const tagChipsBox = document.getElementById('kmPopularTagChips');
            if (tagChipsBox) {
                const topChips = buildTopTagChips(firebaseSearchDocuments, 8);
                const activeTag = (document.getElementById('globalTagFilter')?.value || '').trim().toLocaleLowerCase('th');
                tagChipsBox.replaceChildren();
                for (const chip of topChips) {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'km-tag-chip' + (activeTag === chip.tag.toLocaleLowerCase('th') ? ' active' : '');
                    btn.textContent = '#' + chip.tag + ' (' + chip.count + ')';
                    btn.addEventListener('click', () => {
                        const tagInput = document.getElementById('globalTagFilter');
                        if (!tagInput) return;
                        tagInput.value = activeTag === chip.tag.toLocaleLowerCase('th') ? '' : chip.tag;
                        renderGlobalDocumentSearch();
                    });
                    tagChipsBox.append(btn);
                }
            }
                        const statusVal = document.getElementById('globalLegalStatusFilter')?.value || 'active-only';
            const yearVal = (document.getElementById('globalYearFilter')?.value || '').trim();
            const tagVal = (document.getElementById('globalTagFilter')?.value || '').trim();
            const kmFilters = {
                legalStatus: (statusVal === 'all' || statusVal === 'active-only') ? 'all' : statusVal,
                hideRepealed: statusVal === 'active-only',
                year: yearVal,
                tag: tagVal,
            };
            const hasKmFilter = Boolean(yearVal || tagVal || (statusVal !== 'active-only' && statusVal !== 'all'));
            if (!query && !hasKmFilter) {
                count.textContent = 'พิมพ์ชื่อเอกสาร เลขที่หนังสือ หรือเลือกตัวกรองกฎหมายเพื่อค้นหาทุกหมวด · โหลดข้อมูลแล้ว ' + readySheets + '/' + totalSheets + ' หมวด';
                return;
            }
            const results = [];
            const seen = new Set();
            // Build the category lookup once per render, not once per document group.
            const categoryTitles = new Map();
            for (const items of Object.values(subMenuData)) {
                for (const item of items) categoryTitles.set(item.subMenuId, item.subMenuTitle);
            }
            if (!hasKmFilter) {
                for (const [subId, docs] of Object.entries(documentData)) {
                    for (const doc of docs) {
                        if (!matchesSearchTerms(doc.docName, query)) continue;
                        const url = safeExternalUrl(doc.docUrl);
                        if (!url) continue;
                        const key = subId + '\\u0000' + url;
                        if (seen.has(key)) continue;
                        seen.add(key);
                        results.push({ name: String(doc.docName || 'เอกสาร'), url, category: categoryTitles.get(subId) || subId });
                    }
                }
            }
            for (const item of firebaseSearchDocuments) {
                if (item.status !== 'published') continue;
                const textMatched = !query || matchesSearchTerms(String(item.title || '') + ' ' + String(item.category || ''), query) || matchesSearchTerms(buildKmExtraText(item), query);
                if (!textMatched) continue;
                if (!matchesKmFilters(item, kmFilters)) continue;
                if (typeof item.url !== 'string' || !/^https:\/\//i.test(item.url)) continue;
                const url = safeExternalUrl(item.url);
                if (!url) continue;
                const key = 'firebase' + '\\u0000' + url;
                if (seen.has(key)) continue;
                seen.add(key);
                results.push({
                    name: String(item.title || 'เอกสาร'),
                    url,
                    category: 'Firebase · ' + String(item.category || 'ไม่ระบุหมวด'),
                    legalStatus: item.legalStatus || 'active',
                    docNumber: item.docNumber || '',
                    buddhistYear: item.buddhistYear || '',
                });
            }
            if (query.length >= 2 && readySheets >= totalSheets && firebaseSearchLoadState !== 'loading') {
                recordKmSearchTelemetry(query, results.length);
            }
            count.textContent = 'พบ ' + results.length + ' รายการ · โหลดข้อมูลแล้ว ' + readySheets + '/' + totalSheets + ' หมวด' +
                (globalSearchFailedSheets.size ? ' · โหลดไม่สำเร็จ ' + globalSearchFailedSheets.size + ' หมวด (ลองโหลดอีกครั้งได้)' :
                    readySheets < totalSheets ? ' (ผลการค้นหายังไม่ครบทุกหมวด)' : '') +
                (firebaseSearchLoadState === 'ready' ? ' · ค้นหา Firebase แล้ว ' + firebaseSearchDocuments.length + ' รายการ' + (firebaseSearchFinished ? ' (ครบแล้ว)' : ' (ยังมีรายการถัดไป)') : firebaseSearchLoadState === 'error' ? ' · โหลด Firebase ไม่สำเร็จ (กดค้นหาชุดถัดไปเพื่อลองอีกครั้ง)' : ' · กำลังโหลด Firebase');
            if (!results.length) {
                const p = document.createElement('p');
                p.textContent = globalSearchFailedSheets.size ? 'ยังไม่พบเอกสารในหมวดที่โหลดสำเร็จ กรุณาลองโหลดหมวดที่ไม่สำเร็จอีกครั้ง' :
                    readySheets < totalSheets ? 'ยังไม่พบเอกสาร กำลังโหลดหมวดที่เหลือ...' : 'ไม่พบเอกสารที่ตรงกับคำค้นหา';
                list.append(p);
                return;
            }
            const fragment = document.createDocumentFragment();
            results.slice(0, 150).forEach(entry => {
                const row = document.createElement('div');
                row.className = 'global-search-row';
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'global-search-open';
                const name = document.createElement('span');
                name.textContent = entry.name;
                const category = document.createElement('small');
                category.textContent = entry.category;
                button.append(name, category);
                if (entry.legalStatus && LEGAL_STATUS_BADGES[entry.legalStatus]) {
                    const badgeMeta = LEGAL_STATUS_BADGES[entry.legalStatus];
                    const badge = document.createElement('span');
                    badge.className = 'km-badge ' + badgeMeta.className;
                    badge.textContent = badgeMeta.label;
                    button.append(badge);
                }
                if (entry.docNumber || entry.buddhistYear) {
                    const meta = document.createElement('small');
                    meta.className = 'km-meta-inline';
                    meta.textContent = [entry.docNumber, entry.buddhistYear ? ('พ.ศ. ' + entry.buddhistYear) : ''].filter(Boolean).join(' · ');
                    button.append(meta);
                }
                button.addEventListener('click', () => openDocumentViewer(entry.name, entry.url));
                row.append(button);
                fragment.append(row);
            });
            list.append(fragment);
            if (results.length > 150) {
                const more = document.createElement('p');
                more.textContent = 'แสดง 150 รายการแรก กรุณาระบุคำค้นหาให้เฉพาะเจาะจงขึ้น';
                list.append(more);
            }
        }

        const ABOUT_PUBLIC_FIELDS = ['name','role','description','contact'];
        const ABOUT_DEFAULTS = Object.freeze({name:'พงศธร บุญประเสริฐ',role:'ผู้ดูแลระบบ',description:'ผู้อำนวยการส่วนกำหนดสิทธิในที่ดินและควบคุมทะเบียนที่ดิน สำนักมาตรฐานการทะเบียนที่ดิน กรมที่ดิน',contact:'ยังไม่ได้ระบุช่องทางติดต่อสำหรับหน้านี้'});
        const ABOUT_LIMITS = Object.freeze({name:120,role:150,description:1000,contact:250});
        let publishedAbout = null;
        function validAbout(data) {
            return data && ABOUT_PUBLIC_FIELDS.every(key => typeof data[key] === 'string' && data[key].trim().length > 0 && data[key].length <= ABOUT_LIMITS[key]);
        }
        async function loadPublishedAbout(navigationRequest) {
            if (!contentDb) return;
            try {
                const snapshot = await getDoc(doc(contentDb,'publicContent','about'));
                if (navigationRequest !== latestNavigationRequest || historyStack[historyStack.length - 1] !== 'about') return;
                const data = snapshot.exists() ? snapshot.data() : null;
                if (validAbout(data)) {
                    publishedAbout = Object.fromEntries(ABOUT_PUBLIC_FIELDS.map(key => [key,data[key]]));
                    for (const key of ABOUT_PUBLIC_FIELDS) {
                        const target = document.getElementById('publishedAbout-' + key);
                        if (target) target.textContent = publishedAbout[key];
                    }
                }
            } catch (error) {
                console.warn('Published About could not be loaded:', error?.code || 'unavailable');
                const note = document.getElementById('publishedAboutNotice');
                if (note && navigationRequest === latestNavigationRequest) note.textContent='ไม่สามารถโหลดข้อมูลล่าสุดได้ ขณะนี้แสดงข้อมูลพื้นฐาน';
            }
        }
        async function publishAbout(data, note, button) {
            if (!verifiedAdmin || !auth.currentUser || !contentDb || !validAbout(data)) return;
            button.disabled = true;
            note.textContent = 'กำลังตรวจสอบสิทธิ์และเผยแพร่ข้อมูล...';
            try {
                const actor = auth.currentUser;
                const token = await actor.getIdTokenResult(true);
                if (!verifiedAdmin || auth.currentUser?.uid !== actor.uid || token.claims.admin !== true) throw new Error('ไม่มีสิทธิ์เผยแพร่');
                const ref = doc(contentDb,'publicContent','about');
                await runTransaction(contentDb, async transaction => {
                    const current = await transaction.get(ref);
                    const version = current.exists() && Number.isSafeInteger(current.data().version) ? current.data().version + 1 : 1;
                    transaction.set(ref,{...data,version,updatedBy:actor.uid,updatedAt:serverTimestamp()});
                });
                publishedAbout = {...data};
                try { localStorage.removeItem(ABOUT_DRAFT_PREFIX + actor.uid); } catch {}
                renderContent('about');
            } catch (error) {
                note.textContent = 'เผยแพร่ไม่สำเร็จ: ' + (error?.code === 'permission-denied' ? 'ยังไม่ได้ตั้งค่ากฎสิทธิ์ Firestore หรือไม่มีสิทธิ์ Admin' : 'กรุณาตรวจสอบการเชื่อมต่อและลองใหม่');
            } finally { button.disabled = false; }
        }
        const ABOUT_DRAFT_PREFIX = 'lawland-about-draft-v1:';
        function readAboutDraft() {
            if (!verifiedAdmin || !auth.currentUser) return null;
            try {
                const raw = localStorage.getItem(ABOUT_DRAFT_PREFIX + auth.currentUser.uid);
                if (!raw) return null;
                const data = JSON.parse(raw);
                if (!data || !['name','role','description','contact'].every(key => typeof data[key] === 'string' && data[key].length <= 1000)) return null;
                return data;
            } catch { return null; }
        }
        function openAboutEditor() {
            if (!verifiedAdmin || !auth.currentUser) return;
            const values = readAboutDraft() || publishedAbout || ABOUT_DEFAULTS;
            mainContentTitle.textContent = 'แก้ไขเมนูเกี่ยวกับฉัน';
            mainContentDisplay.replaceChildren();
            const form = document.createElement('form');
            form.className = 'max-w-2xl mx-auto bg-white rounded-xl p-5 space-y-4';
            const fields = [['name','ชื่อที่แสดง',120],['role','ตำแหน่งหรือคำอธิบาย',150],['description','รายละเอียด',1000],['contact','ช่องทางติดต่อ',250]];
            for (const [key,label,max] of fields) {
                const wrap = document.createElement('div');
                const caption = document.createElement('label');
                caption.textContent = label;caption.className='block font-medium mb-1';
                const input = document.createElement(key === 'description' ? 'textarea' : 'input');
                input.name=key;input.required=true;input.maxLength=max;input.value=values[key];input.className='w-full rounded-lg border p-2 text-gray-900';
                caption.append(input);wrap.append(caption);form.append(wrap);
            }
            const note = document.createElement('p');
            note.className='text-sm text-amber-800';
            note.textContent='บันทึกฉบับร่างไว้ในเบราว์เซอร์ หรือกดเผยแพร่เพื่อให้ผู้ใช้ทุกคนเห็น (ต้องตั้งค่ากฎ Firestore ก่อน)';
            form.append(note);
            const save = document.createElement('button');
            save.type='submit';save.className='rounded-lg bg-emerald-700 text-white px-4 py-2';save.textContent='บันทึกฉบับร่าง';
            form.append(save);
            const publish = document.createElement('button');
            publish.type='button';publish.className='ml-2 rounded-lg bg-blue-700 text-white px-4 py-2';publish.textContent='เผยแพร่ให้ผู้ใช้ทุกคน';
            form.append(publish);
            publish.addEventListener('click',()=>{
                const data=Object.fromEntries(fields.map(([key])=>[key,form.elements.namedItem(key).value.trim()]));
                if (!validAbout(data)) {note.textContent='กรุณากรอกข้อมูลทุกช่องตามความยาวที่กำหนด';return;}
                publishAbout(data,note,publish);
            });
            form.addEventListener('submit',event=>{
                event.preventDefault();
                if (!verifiedAdmin || !auth.currentUser) return;
                const data=Object.fromEntries(fields.map(([key])=>[key,form.elements.namedItem(key).value.trim()]));
                if (Object.values(data).some(value=>!value)) return;
                try { localStorage.setItem(ABOUT_DRAFT_PREFIX + auth.currentUser.uid,JSON.stringify(data));renderContent('about'); }
                catch { note.textContent='ไม่สามารถบันทึกฉบับร่างในเบราว์เซอร์นี้ได้'; }
            });
            mainContentDisplay.append(form);
        }


        function buildAdminMenuTargetOptions() {
            const options = [];
            const seen = new Set();
            const walk = (parentId, trail) => {
                const children = subMenuData[parentId] || [];
                children.forEach(item => {
                    if (!item || typeof item.subMenuId !== 'string') return;
                    const title = String(item.subMenuTitle || item.subMenuId).trim();
                    const nextTrail = trail ? `${trail} › ${title}` : title;
                    const grandChildren = subMenuData[item.subMenuId] || [];
                    if (!seen.has(item.subMenuId)) {
                        seen.add(item.subMenuId);
                        options.push({ id: item.subMenuId, label: nextTrail, isLeaf: grandChildren.length === 0 });
                    }
                    if (grandChildren.length > 0) walk(item.subMenuId, nextTrail);
                });
            };
            mainMenuData.forEach(main => {
                if (!main || !main.menuId || main.menuId === 'settings' || main.menuId === 'about' || main.menuId === 'home') return;
                const mainTitle = String(main.menuTitle || main.menuId).trim();
                const kids = subMenuData[main.menuId] || [];
                if (kids.length === 0) {
                    if (!seen.has(main.menuId)) {
                        seen.add(main.menuId);
                        options.push({ id: main.menuId, label: mainTitle, isLeaf: true });
                    }
                } else {
                    walk(main.menuId, mainTitle);
                }
            });
            // Also include any home sub-cards not already captured under main menus
            walk('home', 'หน้าหลัก');
            return options;
        }

        function renderAdminWorkspace() {
            const host = document.getElementById('adminWorkspace');
            if (!host) return;
            if (!verifiedAdmin) {
                host.classList.add('hidden');
                host.innerHTML = '';
                return;
            }
            host.classList.remove('hidden');
            const menuOptions = buildAdminMenuTargetOptions();
            const optionsHtml = menuOptions.map(opt =>
                `<option value="${escapeHtml(opt.id)}">${escapeHtml(opt.label)}</option>`
            ).join('');
            const parentMenus = mainMenuData.filter(m => m.menuId && !['settings', 'about'].includes(m.menuId));
            const parentMenuOptionsHtml = parentMenus.map(m =>
                `<option value="${escapeHtml(m.menuId)}">${escapeHtml(m.menuTitle || m.menuId)}</option>`
            ).join('');
            host.innerHTML = `
                <details class="admin-quick-publish-card">
                    <summary class="admin-quick-publish-summary">
                        <span>🛠️ จัดการเนื้อหา &amp; เมนู (เพิ่ม / แก้ไข / ลบ / จัดลำดับเมนูย่อย)</span>
                        <span class="admin-quick-publish-badge">แอดมิน</span>
                    </summary>
                    <form id="adminQuickDocForm" class="admin-quick-publish-form">
                        <input id="adminQuickDocEditId" type="hidden" value="">
                        <input id="adminQuickDocEditVersion" type="hidden" value="1">
                        <div class="admin-qp-field admin-qp-full">
                            <label for="adminQuickDocCategory">เลือกเมนูปลายทาง *</label>
                            <select id="adminQuickDocCategory" required>
                                <option value="">-- เลือกเมนูที่ต้องการเพิ่มเนื้อหา --</option>
                                ${optionsHtml}
                            </select>
                        </div>
                        <div class="admin-qp-field admin-qp-full">
                            <label for="adminQuickDocTitle">ชื่อเอกสาร / เนื้อหา *</label>
                            <input id="adminQuickDocTitle" type="text" required maxlength="180" placeholder="เช่น หนังสือเวียน ด่วนที่สุด ที่ มท 0515.2/ว ...">
                        </div>
                        <div class="admin-qp-field admin-qp-full">
                            <label for="adminQuickDocUrl">ลิงก์เอกสาร Google Drive / PDF (HTTPS) *</label>
                            <div class="admin-qp-url-row">
                                <input id="adminQuickDocUrl" type="url" required maxlength="1500" placeholder="https://drive.google.com/file/d/...">
                                <button id="adminQuickDocPreviewBtn" type="button" class="admin-qp-secondary-btn">👁️ พรีวิวก่อนบันทึก</button>
                            </div>
                        </div>
                        <div id="adminQuickDocPreviewBox" class="admin-qp-preview-box admin-qp-full" hidden>
                            <div class="modal-head">
                                <div>
                                    <strong>👁️ พรีวิวหน้าเอกสารก่อนบันทึก</strong>
                                    <div id="adminQuickDocPreviewMeta" class="admin-qp-preview-meta"></div>
                                </div>
                                <button id="adminQuickDocPreviewCloseBtn" type="button" class="admin-qp-secondary-btn">✕ ปิดพรีวิว</button>
                            </div>
                            <iframe id="adminQuickDocPreviewFrame" class="admin-qp-preview-frame" title="พรีวิวเอกสารก่อนบันทึก" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" loading="lazy"></iframe>
                            <div class="admin-qp-preview-foot">
                                <a id="adminQuickDocPreviewExternal" target="_blank" rel="noopener noreferrer">เปิดลิงก์ต้นทางในแท็บใหม่ ↗</a>
                            </div>
                        </div>
                        <div class="admin-qp-field admin-qp-full">
                            <label for="adminQuickDocDesc">คำอธิบาย / สรุปสาระสำคัญ *</label>
                            <textarea id="adminQuickDocDesc" rows="2" required maxlength="2000" placeholder="สรุปประเด็นสำคัญหรือแนวทางปฏิบัติของเอกสารนี้..."></textarea>
                        </div>
                        <div class="admin-qp-field">
                            <label for="adminQuickDocLegalStatus">สถานะกฎหมาย</label>
                            <select id="adminQuickDocLegalStatus">
                                <option value="active">บังคับใช้อยู่</option>
                                <option value="amended">แก้ไขเพิ่มเติม</option>
                                <option value="repealed">ยกเลิกแล้ว</option>
                            </select>
                        </div>
                        <div class="admin-qp-field">
                            <label for="adminQuickDocNumber">เลขที่หนังสือ / มาตรา (ไม่บังคับ)</label>
                            <input id="adminQuickDocNumber" type="text" maxlength="100" placeholder="เช่น มท 0515.1/ว 1234">
                        </div>
                        <div class="admin-qp-field">
                            <label for="adminQuickDocYear">ปี พ.ศ. (ไม่บังคับ)</label>
                            <input id="adminQuickDocYear" type="number" min="2400" max="2700" placeholder="เช่น 2569">
                        </div>
                        <div class="admin-qp-field">
                            <label for="adminQuickDocTags">แท็กคำสำคัญ คั่นด้วย , (ไม่บังคับ)</label>
                            <input id="adminQuickDocTags" type="text" placeholder="เช่น โอนมรดก, โฉนดที่ดิน">
                        </div>
                        <div class="admin-qp-actions admin-qp-full">
                            <button id="adminQuickDocSubmitBtn" type="submit" class="admin-qp-submit-btn">🔥 บันทึกเข้า Firebase ทันที</button>
                            <button id="adminQuickDocCancelEditBtn" type="button" class="admin-qp-secondary-btn" hidden>ยกเลิกการแก้ไข</button>
                            <span id="adminQuickDocStatus" class="admin-qp-status" role="status" aria-live="polite"></span>
                        </div>
                    </form>

                    <details id="adminManageDocsDetails" class="admin-qp-subcard">
                        <summary class="admin-qp-subsummary">📚 แก้ไข / ลบเอกสารเดิมใน Firebase</summary>
                        <div class="admin-qp-manage-bar">
                            <input id="adminManageDocsSearch" type="search" placeholder="ค้นหาชื่อเอกสารหรือเลขหนังสือ...">
                            <button id="adminManageDocsRefreshBtn" type="button" class="admin-qp-secondary-btn">🔄 โหลดรายการ</button>
                        </div>
                        <div id="adminManageDocsList" class="admin-qp-manage-list"></div>
                    </details>

                    <details id="adminSubmenuOrderDetails" class="admin-qp-subcard">
                        <summary class="admin-qp-subsummary">↕️ จัดลำดับเมนูย่อย (menuOverrides)</summary>
                        <div class="admin-qp-manage-bar">
                            <select id="adminOrderParentSelect" aria-label="เลือกเมนูหลักที่ต้องการจัดลำดับเมนูย่อย">
                                ${parentMenuOptionsHtml}
                            </select>
                            <button id="adminSaveSubmenuOrderBtn" type="button" class="admin-qp-submit-btn">💾 บันทึกลำดับเมนูย่อย</button>
                        </div>
                        <div id="adminSubmenuOrderStatus" class="admin-qp-status" role="status" aria-live="polite"></div>
                        <div id="adminSubmenuOrderList" class="admin-qp-manage-list"></div>
                    </details>

                    <details id="adminAboutEditorDetails" class="admin-qp-subcard">
                        <summary class="admin-qp-subsummary">ℹ️ แก้ไขหน้าเกี่ยวกับ (publicContent/about)</summary>
                        <form id="adminQuickAboutForm" class="admin-quick-publish-form">
                            <div class="admin-qp-field">
                                <label for="adminAboutName">ชื่อระบบ / ผู้ดูแล *</label>
                                <input id="adminAboutName" type="text" required maxlength="120" value="${escapeHtml((publishedAbout || ABOUT_DEFAULTS).name)}">
                            </div>
                            <div class="admin-qp-field">
                                <label for="adminAboutRole">บทบาท / หน่วยงาน *</label>
                                <input id="adminAboutRole" type="text" required maxlength="150" value="${escapeHtml((publishedAbout || ABOUT_DEFAULTS).role)}">
                            </div>
                            <div class="admin-qp-field admin-qp-full">
                                <label for="adminAboutDescription">รายละเอียดเกี่ยวกับระบบ *</label>
                                <textarea id="adminAboutDescription" rows="3" required maxlength="1000">${escapeHtml((publishedAbout || ABOUT_DEFAULTS).description)}</textarea>
                            </div>
                            <div class="admin-qp-field admin-qp-full">
                                <label for="adminAboutContact">ช่องทางติดต่อ *</label>
                                <input id="adminAboutContact" type="text" required maxlength="250" value="${escapeHtml((publishedAbout || ABOUT_DEFAULTS).contact)}">
                            </div>
                            <div class="admin-qp-actions admin-qp-full">
                                <button id="adminAboutSaveBtn" type="submit" class="admin-qp-submit-btn">💾 บันทึกหน้าเกี่ยวกับเข้า Firebase</button>
                                <span id="adminAboutStatus" class="admin-qp-status" role="status" aria-live="polite"></span>
                            </div>
                        </form>
                    </details>
                </details>
            `;
            const form = document.getElementById('adminQuickDocForm');
            if (!form) return;

            let managedDocsCache = [];
            let pendingDeleteId = '';

            const resetEditMode = () => {
                const editIdEl = document.getElementById('adminQuickDocEditId');
                const editVerEl = document.getElementById('adminQuickDocEditVersion');
                const submitBtn = document.getElementById('adminQuickDocSubmitBtn');
                const cancelBtn = document.getElementById('adminQuickDocCancelEditBtn');
                if (editIdEl) editIdEl.value = '';
                if (editVerEl) editVerEl.value = '1';
                if (submitBtn) submitBtn.textContent = '🔥 บันทึกเข้า Firebase ทันที';
                if (cancelBtn) cancelBtn.hidden = true;
            };

            const closeDocPreview = () => {
                const box = document.getElementById('adminQuickDocPreviewBox');
                const frame = document.getElementById('adminQuickDocPreviewFrame');
                if (box) box.hidden = true;
                if (frame) frame.removeAttribute('src');
            };

            document.getElementById('adminQuickDocPreviewBtn')?.addEventListener('click', () => {
                const url = document.getElementById('adminQuickDocUrl')?.value.trim() || '';
                const statusEl = document.getElementById('adminQuickDocStatus');
                const safeUrl = safeExternalUrl(url);
                if (!safeUrl || !/^https:\/\/.+/.test(safeUrl)) {
                    if (statusEl) statusEl.textContent = 'กรุณาวางลิงก์เอกสารที่ขึ้นต้นด้วย https:// ก่อนกดพรีวิว';
                    return;
                }
                const box = document.getElementById('adminQuickDocPreviewBox');
                const frame = document.getElementById('adminQuickDocPreviewFrame');
                const meta = document.getElementById('adminQuickDocPreviewMeta');
                const ext = document.getElementById('adminQuickDocPreviewExternal');
                const embedUrl = documentEmbedUrl(safeUrl);
                const isDrive = /drive\.google\.com|docs\.google\.com/i.test(safeUrl);
                if (meta) {
                    meta.textContent = isDrive
                        ? 'ตรวจพบลิงก์ Google Drive / Docs — แปลงเป็นโหมดฝังพรีวิวให้อัตโนมัติ'
                        : 'กำลังแสดงพรีวิวจากลิงก์ HTTPS ปลายทาง';
                }
                if (frame) frame.src = embedUrl;
                if (ext) ext.href = safeUrl;
                if (box) box.hidden = false;
                if (statusEl) statusEl.textContent = '';
            });

            document.getElementById('adminQuickDocPreviewCloseBtn')?.addEventListener('click', closeDocPreview);

            document.getElementById('adminQuickDocCancelEditBtn')?.addEventListener('click', () => {
                form.reset();
                resetEditMode();
                closeDocPreview();
                const statusEl = document.getElementById('adminQuickDocStatus');
                if (statusEl) statusEl.textContent = 'ยกเลิกการแก้ไขแล้ว';
            });

            const renderManagedDocsList = () => {
                const listEl = document.getElementById('adminManageDocsList');
                if (!listEl) return;
                const q = (document.getElementById('adminManageDocsSearch')?.value || '').trim().toLowerCase();
                const filtered = managedDocsCache.filter(d => {
                    if (d.status === 'trashed') return false;
                    if (!q) return true;
                    return `${d.title || ''} ${d.docNumber || ''} ${d.category || ''}`.toLowerCase().includes(q);
                });
                if (filtered.length === 0) {
                    listEl.innerHTML = '<p class="admin-qp-empty">ยังไม่พบเอกสารที่จัดการได้ใน Firebase</p>';
                    return;
                }
                listEl.innerHTML = filtered.map(d => `
                    <div class="admin-qp-doc-row">
                        <div class="admin-qp-doc-info">
                            <div class="admin-qp-doc-title">${escapeHtml(d.title || 'ไม่ระบุชื่อ')}</div>
                            <div class="admin-qp-doc-meta">เมนู: ${escapeHtml(d.category || '-')} · ${escapeHtml(d.docNumber || 'ไม่ระบุเลขหนังสือ')}</div>
                        </div>
                        <div class="admin-qp-doc-btns">
                            <button type="button" class="admin-qp-secondary-btn admin-qp-edit-btn" data-doc-id="${escapeHtml(d.id)}">✏️ แก้ไข</button>
                            <button type="button" class="admin-qp-danger-btn admin-qp-delete-btn" data-doc-id="${escapeHtml(d.id)}">${pendingDeleteId === d.id ? 'ยืนยันลบ?' : '🗑️ ลบ'}</button>
                        </div>
                    </div>
                `).join('');
                listEl.querySelectorAll('.admin-qp-edit-btn').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const target = managedDocsCache.find(x => x.id === btn.dataset.docId);
                        if (!target) return;
                        document.getElementById('adminQuickDocEditId').value = target.id;
                        document.getElementById('adminQuickDocEditVersion').value = String(Number(target.version) || 1);
                        document.getElementById('adminQuickDocCategory').value = target.category || '';
                        document.getElementById('adminQuickDocTitle').value = target.title || '';
                        document.getElementById('adminQuickDocUrl').value = target.url || '';
                        document.getElementById('adminQuickDocDesc').value = target.description || '';
                        document.getElementById('adminQuickDocLegalStatus').value = target.legalStatus || 'active';
                        document.getElementById('adminQuickDocNumber').value = target.docNumber || '';
                        document.getElementById('adminQuickDocYear').value = target.buddhistYear ? String(target.buddhistYear) : '';
                        document.getElementById('adminQuickDocTags').value = Array.isArray(target.tags) ? target.tags.join(', ') : '';
                        document.getElementById('adminQuickDocSubmitBtn').textContent = '💾 บันทึกการแก้ไขเข้า Firebase';
                        document.getElementById('adminQuickDocCancelEditBtn').hidden = false;
                        const statusEl = document.getElementById('adminQuickDocStatus');
                        if (statusEl) statusEl.textContent = 'กำลังแก้ไข: ' + (target.title || '');
                        form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    });
                });
                listEl.querySelectorAll('.admin-qp-delete-btn').forEach(btn => {
                    btn.addEventListener('click', async () => {
                        const docId = btn.dataset.docId;
                        if (pendingDeleteId !== docId) {
                            pendingDeleteId = docId;
                            renderManagedDocsList();
                            return;
                        }
                        const target = managedDocsCache.find(x => x.id === docId);
                        const user = auth?.currentUser;
                        if (!target || !user || !contentDb) return;
                        btn.disabled = true;
                        try {
                            const token = await user.getIdTokenResult(true);
                            if (token.claims.admin !== true) return;
                            const nextVer = (Number(target.version) || 1) + 1;
                            const trashPayload = {
                                title: String(target.title || 'deleted').slice(0, 180),
                                category: String(target.category || 'general').slice(0, 100),
                                url: String(target.url || 'https://example.com'),
                                description: String(target.description || '-').slice(0, 2000),
                                status: 'trashed',
                                version: nextVer,
                                updatedBy: user.uid,
                                updatedAt: serverTimestamp()
                            };
                            const ref = doc(contentDb, 'managedDocuments', docId);
                            await updateDoc(ref, trashPayload);
                            await deleteDoc(ref);
                            pendingDeleteId = '';
                            managedDocsCache = managedDocsCache.filter(x => x.id !== docId);
                            firebaseSearchDocuments = firebaseSearchDocuments.filter(x => x.id !== docId);
                            renderManagedDocsList();
                            showMessage('ลบเอกสารออกจาก Firebase เรียบร้อยแล้ว', 'success');
                        } catch (err) {
                            console.error('Admin delete doc failed:', err);
                            pendingDeleteId = '';
                            renderManagedDocsList();
                            showMessage('ลบเอกสารไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ Firestore', 'error');
                        }
                    });
                });
            };

            const loadManagedDocs = async () => {
                const listEl = document.getElementById('adminManageDocsList');
                if (!contentDb || !listEl) return;
                listEl.innerHTML = '<p class="admin-qp-empty">กำลังโหลดรายการเอกสารจาก Firebase...</p>';
                try {
                    const snap = await getDocs(query(collection(contentDb, 'managedDocuments'), limit(60)));
                    managedDocsCache = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                    renderManagedDocsList();
                } catch (err) {
                    console.error('Load managedDocuments failed:', err);
                    listEl.innerHTML = '<p class="admin-qp-empty">โหลดรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</p>';
                }
            };

            document.getElementById('adminManageDocsDetails')?.addEventListener('toggle', (ev) => {
                if (ev.target.open && managedDocsCache.length === 0) loadManagedDocs();
            });
            document.getElementById('adminManageDocsRefreshBtn')?.addEventListener('click', loadManagedDocs);
            document.getElementById('adminManageDocsSearch')?.addEventListener('input', renderManagedDocsList);

            // Submenu reorder manager
            let workingSubmenus = [];
            const renderSubmenuOrderList = () => {
                const listEl = document.getElementById('adminSubmenuOrderList');
                if (!listEl) return;
                if (workingSubmenus.length === 0) {
                    listEl.innerHTML = '<p class="admin-qp-empty">เมนูหลักนี้ยังไม่มีเมนูย่อย</p>';
                    return;
                }
                listEl.innerHTML = workingSubmenus.map((item, idx) => `
                    <div class="admin-qp-doc-row">
                        <div class="admin-qp-doc-info">
                            <div class="admin-qp-doc-title">${idx + 1}. ${escapeHtml(item.subMenuTitle || item.subMenuId)}</div>
                            <div class="admin-qp-doc-meta">รหัสเมนูย่อย: ${escapeHtml(item.subMenuId)}</div>
                        </div>
                        <div class="admin-qp-doc-btns">
                            <button type="button" class="admin-qp-secondary-btn admin-qp-move-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''}>▲ ขึ้น</button>
                            <button type="button" class="admin-qp-secondary-btn admin-qp-move-down" data-idx="${idx}" ${idx === workingSubmenus.length - 1 ? 'disabled' : ''}>▼ ลง</button>
                        </div>
                    </div>
                `).join('');
                listEl.querySelectorAll('.admin-qp-move-up').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const i = Number(btn.dataset.idx);
                        if (i <= 0) return;
                        [workingSubmenus[i - 1], workingSubmenus[i]] = [workingSubmenus[i], workingSubmenus[i - 1]];
                        renderSubmenuOrderList();
                    });
                });
                listEl.querySelectorAll('.admin-qp-move-down').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const i = Number(btn.dataset.idx);
                        if (i >= workingSubmenus.length - 1) return;
                        [workingSubmenus[i], workingSubmenus[i + 1]] = [workingSubmenus[i + 1], workingSubmenus[i]];
                        renderSubmenuOrderList();
                    });
                });
            };
            const loadSubmenusForParent = () => {
                const parentId = document.getElementById('adminOrderParentSelect')?.value || '';
                workingSubmenus = subMenuData
                    .filter(s => s.parentMenuId === parentId)
                    .sort((a, b) => Number(a.subMenuOrder ?? 9999) - Number(b.subMenuOrder ?? 9999))
                    .map(s => ({ ...s }));
                renderSubmenuOrderList();
            };
            document.getElementById('adminOrderParentSelect')?.addEventListener('change', loadSubmenusForParent);
            document.getElementById('adminSubmenuOrderDetails')?.addEventListener('toggle', (ev) => {
                if (ev.target.open) loadSubmenusForParent();
            });
            document.getElementById('adminQuickAboutForm')?.addEventListener('submit', async (ev) => {
                ev.preventDefault();
                const statusEl = document.getElementById('adminAboutStatus');
                const saveBtn = document.getElementById('adminAboutSaveBtn');
                const data = {
                    name: (document.getElementById('adminAboutName')?.value || '').trim(),
                    role: (document.getElementById('adminAboutRole')?.value || '').trim(),
                    description: (document.getElementById('adminAboutDescription')?.value || '').trim(),
                    contact: (document.getElementById('adminAboutContact')?.value || '').trim(),
                };
                if (!validAbout(data)) {
                    if (statusEl) statusEl.textContent = 'กรุณากรอกข้อมูลหน้าเกี่ยวกับให้ครบทุกช่องและไม่เกินความยาวที่กำหนด';
                    return;
                }
                await publishAbout(data, statusEl, saveBtn);
                if (historyStack[historyStack.length - 1] === 'about') {
                    renderContent('about', true);
                }
            });

            document.getElementById('adminSaveSubmenuOrderBtn')?.addEventListener('click', async () => {
                const statusEl = document.getElementById('adminSubmenuOrderStatus');
                const saveBtn = document.getElementById('adminSaveSubmenuOrderBtn');
                const user = auth?.currentUser;
                if (!user || !contentDb || workingSubmenus.length === 0) return;
                if (saveBtn) saveBtn.disabled = true;
                if (statusEl) statusEl.textContent = 'กำลังบันทึกลำดับเมนูย่อยเข้า Firebase...';
                try {
                    const token = await user.getIdTokenResult(true);
                    if (token.claims.admin !== true) {
                        if (statusEl) statusEl.textContent = 'บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ';
                        return;
                    }
                    for (let i = 0; i < workingSubmenus.length; i++) {
                        const item = workingSubmenus[i];
                        const nextOrder = (i + 1) * 10;
                        const ref = doc(contentDb, 'menuOverrides', item.subMenuId);
                        const existingSnap = await getDoc(ref);
                        const prevVer = existingSnap.exists() ? (Number(existingSnap.data().version) || 0) : 0;
                        await setDoc(ref, {
                            kind: 'sub',
                            title: String(item.subMenuTitle || item.subMenuId).slice(0, 120),
                            parentMenuId: String(item.parentMenuId || '').slice(0, 100),
                            order: nextOrder,
                            active: true,
                            version: prevVer + 1,
                            updatedBy: user.uid,
                            updatedAt: serverTimestamp()
                        });
                        const local = subMenuData.find(s => s.subMenuId === item.subMenuId);
                        if (local) local.subMenuOrder = nextOrder;
                    }
                    subMenuData.sort((a, b) => Number(a.subMenuOrder ?? 9999) - Number(b.subMenuOrder ?? 9999));
                    renderSidebar();
                    if (statusEl) statusEl.textContent = '✅ บันทึกลำดับเมนูย่อยเข้า Firebase เรียบร้อยแล้ว';
                    showMessage('อัปเดตลำดับเมนูย่อยเรียบร้อยแล้ว', 'success');
                } catch (err) {
                    console.error('Save submenu order failed:', err);
                    if (statusEl) statusEl.textContent = 'บันทึกลำดับไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ Firestore';
                } finally {
                    if (saveBtn) saveBtn.disabled = false;
                }
            });

            form.addEventListener('submit', async (event) => {
                event.preventDefault();
                const statusEl = document.getElementById('adminQuickDocStatus');
                const submitBtn = document.getElementById('adminQuickDocSubmitBtn');
                const user = auth?.currentUser;
                if (!user || !contentDb) {
                    if (statusEl) statusEl.textContent = 'ไม่พบการเชื่อมต่อ Firebase หรือบัญชีผู้ดูแลระบบ';
                    return;
                }
                const editId = document.getElementById('adminQuickDocEditId')?.value.trim() || '';
                const editVer = Number.parseInt(document.getElementById('adminQuickDocEditVersion')?.value || '1', 10) || 1;
                const category = document.getElementById('adminQuickDocCategory')?.value.trim() || '';
                const title = document.getElementById('adminQuickDocTitle')?.value.trim() || '';
                const url = document.getElementById('adminQuickDocUrl')?.value.trim() || '';
                const description = document.getElementById('adminQuickDocDesc')?.value.trim() || '';
                const legalStatus = document.getElementById('adminQuickDocLegalStatus')?.value || 'active';
                const docNumber = document.getElementById('adminQuickDocNumber')?.value.trim() || '';
                const yearRaw = document.getElementById('adminQuickDocYear')?.value.trim() || '';
                const tagsRaw = document.getElementById('adminQuickDocTags')?.value.trim() || '';

                if (!category || !title || !description) {
                    if (statusEl) statusEl.textContent = 'กรุณากรอกเมนูปลายทาง ชื่อเอกสาร และคำอธิบายให้ครบถ้วน';
                    return;
                }
                if (!/^https:\/\/.+/.test(url) || url.length > 1500) {
                    if (statusEl) statusEl.textContent = 'กรุณาระบุลิงก์เอกสารที่ขึ้นต้นด้วย https:// เท่านั้น';
                    return;
                }
                const payload = {
                    title: title.slice(0, 180),
                    category: category.slice(0, 100),
                    url,
                    description: description.slice(0, 2000),
                    status: 'published',
                    legalStatus: ['active', 'amended', 'repealed'].includes(legalStatus) ? legalStatus : 'active',
                    version: editId ? editVer + 1 : 1,
                    updatedBy: user.uid,
                    updatedAt: serverTimestamp()
                };
                if (docNumber) payload.docNumber = docNumber.slice(0, 100);
                if (yearRaw) {
                    const parsedYear = Number.parseInt(yearRaw, 10);
                    if (Number.isInteger(parsedYear) && parsedYear >= 2400 && parsedYear <= 2700) {
                        payload.buddhistYear = parsedYear;
                    }
                }
                if (tagsRaw) {
                    const tags = tagsRaw.split(',').map(t => t.trim()).filter(Boolean).slice(0, 10);
                    if (tags.length > 0) payload.tags = tags;
                }

                if (submitBtn) submitBtn.disabled = true;
                if (statusEl) statusEl.textContent = 'กำลังตรวจสอบสิทธิ์และบันทึกเข้า Firebase...';
                try {
                    const token = await user.getIdTokenResult(true);
                    if (token.claims.admin !== true) {
                        if (statusEl) statusEl.textContent = 'บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบในการจัดการเนื้อหา';
                        return;
                    }
                    if (editId) {
                        await updateDoc(doc(contentDb, 'managedDocuments', editId), payload);
                        const idx = managedDocsCache.findIndex(x => x.id === editId);
                        if (idx >= 0) managedDocsCache[idx] = { id: editId, ...payload, updatedAt: Date.now() };
                        const sIdx = firebaseSearchDocuments.findIndex(x => x.id === editId);
                        if (sIdx >= 0) firebaseSearchDocuments[sIdx] = { id: editId, ...payload, updatedAt: Date.now() };
                    } else {
                        const createdRef = await addDoc(collection(contentDb, 'managedDocuments'), payload);
                        const savedObj = { id: createdRef.id, ...payload, updatedAt: Date.now() };
                        firebaseSearchDocuments.push(savedObj);
                        managedDocsCache.unshift(savedObj);
                    }
                    form.reset();
                    resetEditMode();
                    closeDocPreview();
                    renderManagedDocsList();
                    if (statusEl) {
                        statusEl.innerHTML = `✅ ${editId ? 'อัปเดตเอกสารใน Firebase แล้ว' : 'บันทึกเข้า Firebase แล้ว'} <button type="button" id="adminQuickJumpBtn" class="admin-qp-jump-btn">เปิดดูในเมนูนี้ →</button>`;
                        document.getElementById('adminQuickJumpBtn')?.addEventListener('click', () => renderContent(category));
                    }
                    showMessage(editId ? 'อัปเดตเอกสารใน Firebase เรียบร้อยแล้ว' : 'เพิ่มเนื้อหาเข้าเมนูและบันทึกลง Firebase เรียบร้อยแล้ว', 'success');
                    if (historyStack[historyStack.length - 1] === category) {
                        renderContent(category, true);
                    }
                } catch (err) {
                    console.error('Admin quick publish failed:', err);
                    if (statusEl) statusEl.textContent = 'บันทึกไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ Firestore หรือลองใหม่อีกครั้ง';
                } finally {
                    if (submitBtn) submitBtn.disabled = false;
                }
            });
        }

        function renderSidebar() {
            const mainMenusToRender = mainMenuData.filter(item => item.menuId !== 'settings' && item.menuId !== 'about');
            const staticMenus = mainMenuData.filter(item => item.menuId === 'settings' || item.menuId === 'about');

            let mainNavHtml = '<ul>';
            mainMenusToRender.forEach(item => {
                mainNavHtml += `<li><a href="#" data-content-id="${escapeHtml(item.menuId)}">${ICONS[item.icon] || ''}<span>${escapeHtml(item.menuTitle)}</span></a></li>`;
            });
            mainNavHtml += '<li class="nav-section-label" role="presentation">พัฒนาความรู้</li>';
            mainNavHtml += '<li><a href="#" data-content-id="km-articles"><span class="nav-ico" aria-hidden="true">📚</span><span>คลังความรู้</span></a></li>';
            mainNavHtml += '<li><a href="#" data-content-id="km-quickcards"><span class="nav-ico" aria-hidden="true">🃏</span><span>การ์ดสรุป</span></a></li>';
            mainNavHtml += '<li><a href="#" data-content-id="km-learning"><span class="nav-ico" aria-hidden="true">🎓</span><span>ศูนย์เรียนรู้</span></a></li>';
            mainNavHtml += '<li><a href="#" data-content-id="km-qa"><span class="nav-ico" aria-hidden="true">💬</span><span>ถาม-ตอบ</span><span id="qaOpenBadge" class="km-nav-badge" hidden></span></a></li>';
            mainNavHtml += '</ul>';
            mainNavHtml += '<details class="reader-sidebar-group"><summary>คลังส่วนตัว</summary><ul>' +
                '<li><a href="#" data-content-id="global-search">ค้นหา KM</a></li>' +
                '<li><a href="#" data-content-id="reader-recent">อ่านล่าสุด</a></li>' +
                '<li><a href="#" data-content-id="reader-later">อ่านภายหลัง</a></li>' +
                '<li><a href="#" data-content-id="km-assistant">ค้นหาอัจฉริยะ</a></li></ul></details>';
            
            let bottomNavHtml = '<div class="mt-auto"><ul>';
            staticMenus.forEach(item => {
                bottomNavHtml += `<li><a href="#" data-content-id="${escapeHtml(item.menuId)}">${ICONS[item.icon] || ''}<span>${escapeHtml(item.menuTitle)}</span></a></li>`;
            });

            if (verifiedAdmin) {
                bottomNavHtml += '<li><a href="#" data-content-id="admin-management">' + (ICONS.settings || '') + '<span>จัดการระบบ</span><span id="adminPendingBadge" class="km-nav-badge" hidden></span></a></li>';
            }
            bottomNavHtml += '</ul></div>';
            
            sidebarNavContainer.innerHTML = mainNavHtml + bottomNavHtml;
            if (historyStack[0] === 'global-search' || historyStack[0] === 'reader-recent' || historyStack[0] === 'reader-later' || historyStack[0] === 'km-assistant') {
                const group = sidebarNavContainer.querySelector('.reader-sidebar-group');
                if (group) group.open = true;
            }
            
            // Re-attach event listeners after rendering
            document.querySelectorAll('.sidebar-nav a').forEach(link => {
                link.addEventListener('click', function(e) {
                    e.preventDefault();
                    const contentId = this.dataset.contentId;
                    historyStack = [contentId]; // Reset history for new top-level section
                    if (contentId === 'global-search' || contentId === 'reader-recent' || contentId === 'reader-later' || contentId === 'km-assistant') { const det = this.closest('details'); if (det) det.open = true; }
                    renderContent(contentId);
                    
                    // Close sidebar on mobile after selection
                    if (window.innerWidth <= 768) {
                        toggleSidebar();
                    }
                });
            });
        }

        function showMessage(message, type) {
            messageBox.textContent = message;
            messageBox.className = `message-box ${type}`;
            messageBox.style.display = 'block';
            setTimeout(() => {
                messageBox.style.display = 'none';
            }, 5000); // Hide after 5 seconds
        }

        // Share concurrent requests for the same document sheet. Keep successful
        // responses for sibling menus even when the user navigates away.
        const pendingDocumentSheets = new Map();
        let documentCacheGeneration = 0;
        function ensureDocumentSheet(sheetName, session = authSessionGeneration) {
            const cacheGeneration = documentCacheGeneration;
            if (loadedDocumentSheets.has(sheetName)) return Promise.resolve();
            if (pendingDocumentSheets.has(sheetName)) return pendingDocumentSheets.get(sheetName);
            const task = fetchData(sheetName, { notifyOnError: false }).then(docs => {
                if (session !== authSessionGeneration || cacheGeneration !== documentCacheGeneration || loadedDocumentSheets.has(sheetName)) return;
                loadedDocumentSheets.add(sheetName);
                docs.forEach(doc => {
                    if (!doc || typeof doc !== 'object' || typeof doc.parentSubMenuId !== 'string' || !doc.parentSubMenuId) return;
                    if (!documentData[doc.parentSubMenuId]) documentData[doc.parentSubMenuId] = [];
                    documentData[doc.parentSubMenuId].push(doc);
                });
                if (historyStack[historyStack.length - 1] === 'global-search') renderGlobalDocumentSearch();
            }).finally(() => {
                if (pendingDocumentSheets.get(sheetName) === task) pendingDocumentSheets.delete(sheetName);
            });
            pendingDocumentSheets.set(sheetName, task);
            return task;
        }
        // Load document metadata after the menu is usable. No PDF files are fetched.
        // Keep concurrency small to avoid saturating Google Apps Script or mobile connections.
        let documentPrefetchGeneration = 0;
        const DOCUMENT_PREFETCH_CONCURRENCY = 2;
        function beginDocumentPrefetch(session = authSessionGeneration) {
            const generation = ++documentPrefetchGeneration;
            const menuIds = [...new Set(mainMenuData.map(item => item.menuId).filter(id =>
                typeof id === 'string' && id && id !== 'settings' && id !== 'about'))];
            const sheets = menuIds.map(id => 'docs_' + id);
            let next = 0;
            const stillCurrent = () => generation === documentPrefetchGeneration &&
                session === authSessionGeneration && activeAuthenticatedUid !== null;
            async function worker() {
                while (stillCurrent() && next < sheets.length) {
                    const sheet = sheets[next++];
                    if (loadedDocumentSheets.has(sheet)) continue;
                    try {
                        await ensureDocumentSheet(sheet, session);
                    } catch (error) {
                        // A failed background request is retried on normal menu navigation.
                        console.warn('Background document preload skipped:', sheet, error);
                    }
                    // Give navigation, painting and input handlers a chance to run.
                    await new Promise(resolve => setTimeout(resolve, 0));
                }
            }
            const schedule = () => {
                if (!stillCurrent()) return;
                for (let i = 0; i < Math.min(DOCUMENT_PREFETCH_CONCURRENCY, sheets.length); i++) {
                    void worker();
                }
            };
            if ('requestIdleCallback' in window) {
                window.requestIdleCallback(schedule, { timeout: 1800 });
            } else {
                setTimeout(schedule, 300);
            }
        }
        // Explicit refresh keeps the in-memory catalog current without reloading PDFs.
        // Fetch first and swap only after a successful response, preserving old data on failure.
        const refreshingDocumentSheets = new Map();
        async function refreshDocumentSheet(sheetName, parentMenuId, session = authSessionGeneration) {
            if (refreshingDocumentSheets.has(sheetName)) return refreshingDocumentSheets.get(sheetName);
            const task = (async () => {
                // Let a background preload finish before requesting a fresh snapshot.
                if (pendingDocumentSheets.has(sheetName)) {
                    try { await pendingDocumentSheets.get(sheetName); } catch { /* refresh retries */ }
                }
                if (session !== authSessionGeneration) return false;
                const docs = await fetchData(sheetName);
                if (session !== authSessionGeneration) return false;
                const childIds = new Set((subMenuData[parentMenuId] || []).map(item => item.subMenuId));
                const replacement = Object.create(null);
                for (const id of childIds) replacement[id] = [];
                for (const doc of docs) {
                    if (!doc || typeof doc !== 'object' || !childIds.has(doc.parentSubMenuId)) continue;
                    replacement[doc.parentSubMenuId].push(doc);
                }
                for (const id of childIds) documentData[id] = replacement[id];
                loadedDocumentSheets.add(sheetName);
                return true;
            })().finally(() => {
                if (refreshingDocumentSheets.get(sheetName) === task) refreshingDocumentSheets.delete(sheetName);
            });
            refreshingDocumentSheets.set(sheetName, task);
            return task;
        }
        let latestNavigationRequest = 0;
        async function renderContent(contentId, isBackNavigation = false, firebaseBatches = 4) {
            const navigationRequest = ++latestNavigationRequest;
            // Update history stack
            if (!isBackNavigation) {
                if (historyStack[historyStack.length - 1] !== contentId) {
                    historyStack.push(contentId);
                }
            }
            
            const currentMainMenuItem = mainMenuData.find(m => m.menuId === contentId);
            const allSubMenus = Object.values(subMenuData).flat();
            const currentSubMenuItem = allSubMenus.find(sm => sm.subMenuId === contentId);
            document.body.dataset.workspace = contentId === 'admin-workspace' ? 'admin' : 'user';
            const title = contentId === 'global-search' ? 'ค้นหาเอกสารทุกหมวด' : contentId === 'reader-recent' ? 'อ่านล่าสุด' : contentId === 'reader-later' ? 'อ่านภายหลัง' : contentId === 'km-articles' ? 'คลังความรู้ (สรุปฎีกา · SOP · FAQ)' : contentId === 'km-quickcards' ? 'การ์ดสรุป & เช็กลิสต์หน้างาน' : contentId === 'km-learning' ? 'ศูนย์เรียนรู้กฎหมายที่ดิน' : contentId === 'km-assistant' ? 'ค้นหาอัจฉริยะ' : contentId === 'km-qa' ? 'กระดานถาม-ตอบกฎหมาย (Q&A)' : currentMainMenuItem?.menuTitle || currentSubMenuItem?.subMenuTitle || contentId;
            mainContentTitle.textContent = title;
            updateSidebarActiveLink();
            renderBreadcrumbs();
            updateMobileBottomNav(contentId);

            let htmlContent = '';
            const backButtonHtml = historyStack.length > 1
                ? `<button id="backButton" class="btn-back"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="currentColor" class="bi bi-arrow-left-circle" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M1 8a7 7 0 1 0 14 0A7 7 0 0 0 1 8zm15 0A8 8 0 1 1 0 8a8 8 0 0 1 16 0zm-4.5-.5a.5.5 0 0 1 0 1H5.707l2.147 2.146a.5.5 0 0 1-.708.708l-3-3a.5.5 0 0 1 0-.708l3-3a.5.5 0 1 1 .708.708L5.707 7.5H11.5z"/></svg><span>ย้อนกลับ</span></button>`
                : '';
            const isSubmenuListView = Boolean(subMenuData[contentId] && subMenuData[contentId].length > 0 && contentId !== 'home');
            const isDocumentListView = !(contentId === 'global-search' || contentId === 'reader-recent' || contentId === 'reader-later' || contentId === 'km-quickcards' || contentId === 'km-learning' || contentId === 'km-articles' || contentId === 'km-qa' || contentId === 'km-assistant' || contentId === 'settings' || contentId === 'admin-workspace' || contentId === 'firebase-published' || (contentId === 'admin-management' && verifiedAdmin) || contentId === 'about' || (subMenuData[contentId] && subMenuData[contentId].length > 0));

            if (backButtonHtml && !isSubmenuListView && !isDocumentListView) {
                htmlContent += backButtonHtml;
            }

            // Determine what to render
            if (contentId === 'global-search') {
                htmlContent += '<div class="global-search"><label for="globalDocumentSearch">ค้นหาจากชื่อเอกสาร เลขที่หนังสือ หรือแท็กทุกหมวด</label><input id="globalDocumentSearch" type="search" autocomplete="off" placeholder="พิมพ์ชื่อเอกสาร เลขที่หนังสือ หรือแท็ก..." aria-describedby="globalDocumentCount"><div id="kmGlobalFilters" class="km-filters-bar" role="group" aria-label="ตัวกรองข้อมูลกฎหมาย"><select id="globalLegalStatusFilter" aria-label="สถานะการบังคับใช้กฎหมาย"><option value="active-only">ซ่อนฉบับยกเลิกแล้ว (ค่าเริ่มต้น)</option><option value="all">ทุกสถานะกฎหมาย</option><option value="active">บังคับใช้อยู่</option><option value="amended">แก้ไขเพิ่มเติม</option><option value="repealed">ยกเลิกแล้ว</option></select><input id="globalYearFilter" type="number" min="2400" max="2700" placeholder="ปี พ.ศ. (เช่น 2567)" aria-label="กรองตามปี พ.ศ."><input id="globalTagFilter" type="search" maxlength="60" placeholder="แท็กคำสำคัญ (เช่น มรดก)" aria-label="กรองตามแท็ก"></div><div id="kmPopularTagChips" class="km-tag-chips" aria-label="แท็กยอดนิยม"></div><p id="globalDocumentCount" role="status"></p><button id="retryGlobalSearch" type="button" hidden class="mb-3 px-3 py-2 rounded-lg border border-gray-300">ลองโหลดหมวดที่ไม่สำเร็จอีกครั้ง</button><div id="globalDocumentResults"></div><button id="loadMoreFirebaseSearch" type="button" hidden class="mt-3 px-3 py-2 rounded-lg border border-gray-300">ค้นหาในเอกสาร Firebase ชุดถัดไป</button></div>';
            } else if (contentId === 'reader-recent' || contentId === 'reader-later') {
                htmlContent += '<div class="km-workspace-privacy" role="note">🔒 ข้อมูลคลังส่วนตัว (อ่านล่าสุด โน้ต และความคืบหน้าการเรียน) เก็บแยกเฉพาะบัญชี Google ของคุณบน Firestore (<code>userWorkspaces/{uid}</code>) เจ้าของบัญชีเท่านั้นที่เข้าถึงได้</div><div class="km-sync-bar"><button id="syncWorkspaceBtn" type="button">ซิงก์คลังส่วนตัวกับบัญชี Google</button><button id="exportNotesMdBtn" type="button" class="km-sync-secondary">ส่งออกโน้ต (.md)</button><button id="exportWorkspaceJsonBtn" type="button" class="km-sync-secondary">สำรองข้อมูล (.json)</button><label class="km-sync-secondary km-import-label" for="importWorkspaceJsonInput">นำเข้าสำรอง (.json)<input id="importWorkspaceJsonInput" type="file" accept=".json,application/json" hidden></label><span id="workspaceSyncStatus" class="text-sm text-gray-600" role="status">☁️ บันทึกและซิงก์อัตโนมัติกับบัญชี Google แล้ว</span></div><label for="readerLibrarySearch">ค้นหาเอกสารในรายการ</label><input id="readerLibrarySearch" type="search" placeholder="พิมพ์ชื่อเอกสาร..." autocomplete="off"><p id="readerLibraryCount" role="status"></p><div id="readerLibraryList"></div>';
            } else if (contentId === 'km-quickcards') {
                htmlContent += '<div id="kmQuickCardsHost" class="km-articles-panel"></div>';
            } else if (contentId === 'km-learning') {
                htmlContent += '<div id="kmLearningHubHost" class="km-articles-panel"></div>';
            } else if (contentId === 'km-articles') {
                const submitCaption = verifiedAdmin ? 'เผยแพร่บทความทันที' : 'ส่งฉบับร่างรอผู้ดูแลอนุมัติ';
                htmlContent += '<div class="km-articles-panel"><details id="kmArticleComposer" class="km-composer-box"><summary>+ เขียน / เสนอบทความ KM ใหม่ (สรุปฎีกา · SOP · FAQ)</summary><form id="inAppArticleForm" class="km-composer-form"><select id="inAppArticleKind" aria-label="ประเภทบทความ"><option value="case-brief">สรุปคำพิพากษาฎีกา</option><option value="sop">คู่มือปฏิบัติงาน (SOP)</option><option value="faq">ถาม-ตอบ (FAQ)</option></select><input id="inAppArticleTitle" required maxlength="180" placeholder="หัวข้อบทความ เช่น สรุปฎีกาที่..."><textarea id="inAppArticleSummary" required maxlength="600" rows="2" placeholder="บทสรุปย่อ 2-3 บรรทัด"></textarea><div class="km-editor-toolbar" role="toolbar" aria-label="เครื่องมือจัดรูปแบบบทความ"><button type="button" class="km-fmt-btn" data-fmt="heading">H2 หัวข้อ</button><button type="button" class="km-fmt-btn" data-fmt="bold">B ตัวหนา</button><button type="button" class="km-fmt-btn" data-fmt="list">• รายการ</button><button type="button" class="km-fmt-btn" data-fmt="callout">⚖️ กล่องเน้นกฎหมาย</button></div><textarea id="inAppArticleBody" required maxlength="12000" rows="5" placeholder="เนื้อหาฉบับเต็ม ข้อเท็จจริง ข้อกฎหมาย หรือขั้นตอนปฏิบัติ..."></textarea><input id="inAppArticleRefUrl" type="url" maxlength="1500" placeholder="ลิงก์เอกสารอ้างอิง HTTPS (ไม่บังคับ)"><input id="inAppArticleTags" maxlength="300" placeholder="แท็กคำสำคัญ คั่นด้วย , (เช่น มรดก, โฉนด)"><div class="km-composer-actions"><button id="inAppArticleSubmitBtn" type="submit">' + submitCaption + '</button><span id="inAppArticleStatus" role="status"></span></div></form></details><div class="km-filters-bar"><input id="kmArticleSearch" type="search" autocomplete="off" placeholder="ค้นหาสรุปฎีกา SOP หรือ FAQ..." aria-label="ค้นหาบทความ KM"><select id="kmArticleKindFilter" aria-label="ประเภทบทความ"><option value="all">ทุกประเภทบทความ</option><option value="case-brief">สรุปคำพิพากษาฎีกา</option><option value="sop">คู่มือปฏิบัติงาน (SOP)</option><option value="faq">ถาม-ตอบ (FAQ)</option></select></div><p id="kmArticleCount" role="status"></p><div id="kmArticleList"></div></div>';
            } else if (contentId === 'km-qa') {
                htmlContent += '<div class="km-qa-panel"><details id="kmQaComposer" class="km-composer-box"><summary>+ ตั้งคำถามข้อกฎหมายใหม่</summary><form id="qaAskForm" class="km-composer-form"><input id="qaTitle" required maxlength="180" placeholder="หัวข้อคำถาม เช่น ขั้นตอนการแบ่งแยกโฉนดกรณีมีชื่อร่วม"><textarea id="qaDetail" required maxlength="3000" rows="4" placeholder="อธิบายข้อเท็จจริงหรือประเด็นข้อกฎหมายที่ต้องการสอบถาม..."></textarea><input id="qaTags" maxlength="200" placeholder="แท็กที่เกี่ยวข้อง คั่นด้วย , (เช่น แบ่งแยก, โฉนด)"><div class="km-composer-actions"><button id="qaSubmitBtn" type="submit">ส่งคำถามเข้ากระดาน</button><span id="qaFormStatus" role="status"></span></div></form></details><div class="km-filters-bar"><input id="qaSearch" type="search" autocomplete="off" placeholder="ค้นหาคำถามหรือคำตอบ..." aria-label="ค้นหากระดานถามตอบ"><select id="qaStatusFilter" aria-label="สถานะคำถาม"><option value="all">ทุกสถานะ</option><option value="open">รอคำตอบ</option><option value="answered">ตอบแล้ว</option></select></div><p id="qaCount" role="status"></p><div id="qaList"></div></div>';
            } else if (contentId === 'km-assistant') {
                htmlContent += '<div class="km-ai-panel"><p class="km-ai-disclaimer">ถามคำถามกฎหมายที่ดิน ระบบจะค้นหาเอกสารและบทความ KM ที่เกี่ยวข้องพร้อมแหล่งอ้างอิงให้ทันที (รองรับการเชื่อมต่อ Gemini / Cloud Function ในอนาคต)</p><div class="km-ai-form"><input id="kmAiQuestion" type="search" maxlength="120" autocomplete="off" placeholder="เช่น การครอบครองปรปักษ์ที่ดินมีโฉนด หรือ ขั้นตอนโอนมรดก..." aria-label="คำถามกฎหมายที่ดิน"><button id="kmAiAskBtn" type="button">ค้นหาและสรุปคำตอบ</button></div><p id="kmAiStatus" class="text-sm text-gray-600" role="status"></p><div id="kmAiAnswer" class="km-ai-answer" aria-live="polite"></div><div id="kmAiCitations" class="km-ai-citations"></div></div>';
            } else if (contentId === 'settings') {
                 htmlContent += `
                    <div class="space-y-6">
                        <div class="setting-item">
                            <h4 class="font-semibold text-lg text-gray-800 mb-3">เลือกธีม</h4>
                            <div id="theme-selector" class="flex flex-wrap gap-3">
                                <button data-theme="mint" class="theme-button px-4 py-2 rounded-lg bg-emerald-500 text-white font-semibold" style="background-color: #059669; color: #ffffff;">เขียวมินต์</button>
                                <button data-theme="blue" class="theme-button px-4 py-2 rounded-lg bg-blue-500 text-white font-semibold" style="background-color: #2563eb; color: #ffffff;">น้ำเงิน</button>
                                <button data-theme="purple" class="theme-button px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold" style="background-color: #4f46e5; color: #ffffff;">อินดิโก</button>
                                <button data-theme="pink" class="theme-button px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold" style="background-color: #e11d48; color: #ffffff;">โรส</button>
                                <button data-theme="orange" class="theme-button px-4 py-2 rounded-lg bg-yellow-800 text-white font-semibold" style="background-color: #80694f; color: #ffffff;">แซนด์</button>
                                <button data-theme="classic" class="theme-button px-4 py-2 rounded-lg bg-slate-600 text-white font-semibold" style="background-color: #475569; color: #ffffff;">สเลต</button>
                                <button data-theme="dark" class="theme-button px-4 py-2 rounded-lg bg-gray-800 text-white font-semibold" style="background-color: #1f2937; color: #ffffff;">ธีมมืด</button>
                            </div>
                        </div>
                        <details class="setting-item" open>
                            <summary class="font-semibold text-lg cursor-pointer">การแสดงผลและการอ่าน</summary>
                            <div class="grid gap-4 mt-3">
                                <label>ขนาดตัวอักษร (ปรับทั้งระบบ 6 ระดับ)<select id="settingFontSize" class="block w-full p-2 border rounded"><option value="xs">เล็กมาก (85%)</option><option value="small">เล็ก (92%)</option><option value="normal">ปกติ (100%)</option><option value="large">ใหญ่ (112%)</option><option value="xl">ใหญ่มาก (125%)</option><option value="xxl">ใหญ่พิเศษ (140%)</option></select></label>
                                <label>รูปแบบรายการ<select id="settingDensity" class="block w-full p-2 border rounded"><option value="comfortable">สบายตา</option><option value="compact">กระชับ</option></select></label>
                                <label>การเรียงลำดับเอกสารเริ่มต้น<select id="settingDocumentSort" class="block w-full p-2 border rounded"><option value="original">ตามลำดับเดิม</option><option value="asc">ชื่อ ก–ฮ</option><option value="desc">ชื่อ ฮ–ก</option></select></label>
                            </div>
                        </details>
                        <details class="setting-item" open>
                            <summary class="font-semibold text-lg cursor-pointer">ข้อมูลและการโหลด</summary>
                            <label class="flex items-center gap-2 mt-3"><input type="checkbox" id="settingPrefetch"> โหลดรายการเอกสารล่วงหน้าในเบื้องหลัง</label>
                            <p class="text-sm text-gray-600 mt-2">การเปลี่ยนตัวเลือกนี้จะมีผลกับการโหลดเบื้องหลังทันที และไม่ลบข้อมูลจาก Google Sheets</p>
                            <p id="settingCacheStatus" class="text-sm text-gray-600 mt-2" role="status"></p>
                            <button type="button" id="settingClearDocumentCache" class="px-3 py-2 rounded-lg border bg-white mt-2">ล้างแคชรายการเอกสาร</button>
                        </details>
                        <details class="setting-item">
                            <summary class="font-semibold text-lg cursor-pointer">ข้อมูลส่วนตัวและประวัติการอ่าน</summary>
                            <p class="text-sm text-gray-600 mt-2">รายการต่อไปนี้บันทึกไว้ในเบราว์เซอร์นี้เท่านั้น การลบไม่กระทบไฟล์บน Google Drive</p>
                            <p id="settingReaderStatus" class="text-sm text-gray-600 mt-2" role="status"></p>
                            <div class="flex flex-wrap gap-2 mt-3">
                                <button type="button" id="settingClearRecent" class="px-3 py-2 rounded-lg border bg-white">ล้างประวัติอ่านล่าสุด</button>
                                <button type="button" id="settingClearLater" class="px-3 py-2 rounded-lg border bg-white">ล้างรายการอ่านภายหลัง</button>
                                <button type="button" id="settingClearNotes" class="px-3 py-2 rounded-lg border bg-white">ลบบันทึกส่วนตัวทั้งหมด</button>
                            </div>
                            <p id="settingPrivacyMessage" class="text-sm text-gray-600 mt-2" role="status"></p>
                        </details>
                        <details class="setting-item">
                            <summary class="font-semibold text-lg cursor-pointer">จัดการการตั้งค่า</summary>
                            <button type="button" id="settingReset" class="px-3 py-2 rounded-lg border bg-white mt-3">คืนค่าตั้งค่าเริ่มต้น</button>
                            <p class="text-sm text-gray-600 mt-2">การตั้งค่าบันทึกเฉพาะบนอุปกรณ์นี้ ไม่รวมรหัสผ่านหรือโทเคน</p>
                        </details>
                        <p class="text-sm text-gray-600">ขณะนี้แอปรองรับภาษาไทย และยังไม่มีระบบแจ้งเตือนเอกสารใหม่</p>
                    </div>
                 `;
            } else if (contentId === 'firebase-published') {
                htmlContent += '<section class="max-w-4xl mx-auto rounded-xl bg-white p-5 shadow-sm"><h2 class="text-xl font-semibold mb-3">เอกสารเผยแพร่จาก Firebase</h2><p class="text-sm text-gray-600 mb-3">แสดงเฉพาะเอกสารที่ผู้ดูแลเผยแพร่แล้ว โดยไม่เปลี่ยนแปลงคลัง Google Sheets เดิม</p><label for="firebasePublishedFilter" class="block mb-2">ค้นหาเอกสาร</label><input id="firebasePublishedFilter" type="search" maxlength="120" class="border rounded-lg p-2 w-full mb-3" placeholder="ชื่อเอกสารหรือหมวดหมู่"><p id="firebasePublishedStatus" role="status">กำลังโหลดเอกสาร…</p><div id="firebasePublishedRows" class="space-y-3 mt-3"></div><button id="firebasePublishedMore" type="button" hidden class="mt-3 rounded-lg bg-blue-700 text-white px-4 py-2">โหลดเอกสารถัดไป</button></section>';
            } else if (contentId === 'admin-management' && verifiedAdmin) {
                htmlContent += '<section class="max-w-4xl mx-auto rounded-xl bg-white p-5 shadow-sm"><h2 class="text-xl font-semibold mb-3">จัดการระบบ</h2><div class="flex flex-wrap gap-3 mb-5"><button id="editAboutMenu" type="button" class="rounded-lg bg-emerald-700 text-white px-4 py-2">แก้ไขเมนูเกี่ยวกับฉัน</button><button id="adminDocumentCatalogButton" type="button" class="rounded-lg bg-blue-700 text-white px-4 py-2">ตรวจสอบคลังเอกสาร</button><a href="./admin-documents.html" class="rounded-lg bg-indigo-700 text-white px-4 py-2">เพิ่มและเผยแพร่เอกสาร (Firebase)</a><a href="./admin-menus.html" class="rounded-lg bg-indigo-700 text-white px-4 py-2">จัดการเมนูหลักและหมวดหมู่ย่อย</a></div><section id="adminDocumentCatalog" hidden aria-label="ภาพรวมคลังเอกสาร"><h3 class="text-lg font-semibold mb-2">รายการเอกสารที่โหลดแล้ว</h3><p class="text-sm text-gray-600 mb-3">แสดงเฉพาะข้อมูลที่โหลดเข้าหน้าเว็บแล้วจาก Google Sheets (อ่านอย่างเดียว) ยังไม่ใช่ระบบแก้ไขหรือเผยแพร่เอกสาร</p><label class="block mb-2" for="adminDocumentFilter">ค้นหาชื่อเอกสาร</label><input id="adminDocumentFilter" type="search" maxlength="120" class="border rounded p-2 w-full mb-3" placeholder="พิมพ์ชื่อเอกสาร"><p id="adminDocumentSummary" role="status" class="text-sm text-gray-600 mb-3"></p><div id="adminDocumentRows" class="space-y-2"></div></section></section>';
            } else if (contentId === 'about') {
                const aboutInfo = publishedAbout || ABOUT_DEFAULTS;
                htmlContent += `
                    <div class="profile-card text-center p-8">
                        <img src="https://placehold.co/120x120/a7f3d0/065f46?text=User" alt="Profile Picture" class="w-32 h-32 rounded-full mx-auto mb-4 border-4 border-white shadow-lg">
                        <h3 id="publishedAbout-name" class="text-2xl font-bold text-gray-800">${escapeHtml(aboutInfo.name)}</h3>
                        <p id="publishedAbout-role" class="text-gray-500 font-medium">${escapeHtml(aboutInfo.role)}</p>
                        <p id="publishedAbout-description" class="mt-4 text-gray-600 max-w-md mx-auto">${escapeHtml(aboutInfo.description)}</p>
                        <p id="publishedAbout-contact" class="mt-6 text-sm text-gray-500">${escapeHtml(aboutInfo.contact)}</p>
                        <p id="publishedAboutNotice" class="text-xs text-gray-500 mt-3" aria-live="polite"></p>
                        ${verifiedAdmin ? '<button id="editAboutMenu" type="button" class="mt-4 rounded-lg bg-emerald-700 text-white px-4 py-2">แก้ไขข้อมูล</button>' : ''}
                    </div>
                `;
            }
            else if (subMenuData[contentId] && subMenuData[contentId].length > 0) {
                if (contentId === 'home') {
                    htmlContent += '<div class="home-search-pair"><form id="homeDocumentSearchForm" class="home-compact-search" role="search"><label for="homeDocumentSearch" class="sr-only">ค้นหาเอกสารทุกหมวด</label><input id="homeDocumentSearch" type="search" autocomplete="off" placeholder="ค้นหาเอกสารทุกหมวด..." required><button type="submit" aria-label="ค้นหาเอกสาร" style="background-color:var(--button-primary-bg)">ค้นหา</button></form>';
                    htmlContent += '<div class="home-category-search"><label for="menuSearch" class="sr-only">ค้นหาหมวดย่อย</label><input id="menuSearch" type="search" autocomplete="off" placeholder="ค้นหาหมวดย่อย..." aria-controls="subMenuGrid" aria-describedby="menuCount"><button id="clearMenuSearch" type="button" aria-label="ล้างคำค้นหาหมวดย่อย" hidden>ล้าง</button></div></div>';
                    htmlContent += `<p id="menuCount" class="text-sm text-gray-600 mb-3" role="status">หมวดทั้งหมด ${subMenuData[contentId].length} รายการ</p>`;
                } else {
                    htmlContent += `<div class="km-inline-toolbar">${backButtonHtml}<label for="menuSearch" class="sr-only">ค้นหาหมวดย่อย</label><input id="menuSearch" type="search" autocomplete="off" placeholder="พิมพ์ชื่อหมวด..." class="p-2 border border-gray-300 rounded-lg" aria-controls="subMenuGrid" aria-describedby="menuCount"><button id="clearMenuSearch" type="button" class="px-3 py-2 rounded-lg border border-gray-300 bg-white">ล้างคำค้นหา</button><p id="menuCount" class="km-inline-count" role="status">หมวดทั้งหมด ${subMenuData[contentId].length} รายการ</p></div>`;
                }
                htmlContent += '<div id="subMenuGrid" class="menu-card-grid">';
                subMenuData[contentId].forEach(item => {
                    const imageUrl = item.imageUrl || defaultImageUrl;
                    htmlContent += `
                        <div class="menu-card" role="button" tabindex="0" aria-label="${escapeHtml(item.subMenuTitle)}" data-menu-search="${escapeHtml(String(item.subMenuTitle ?? '').toLocaleLowerCase('th'))}" data-menu-item="${escapeHtml(item.subMenuId)}">
                            <div class="menu-card-image-wrapper">
                                <img src="${escapeHtml(safeExternalUrl(imageUrl) || defaultImageUrl)}" alt="${escapeHtml(item.subMenuTitle)}" class="menu-card-image" onerror="this.onerror=null;this.src='${defaultImageUrl}'">
                            </div>
                            <span class="menu-card-text">${escapeHtml(item.subMenuTitle)}</span>
                        </div>`;
                });
                htmlContent += '</div><p id="menuSearchEmpty" class="text-gray-600 mt-4 hidden" role="status">ไม่พบหมวดที่ตรงกับคำค้นหา</p>';
            } else {
                // Lazy load documents if not already fetched
                // Resolve the document sheet from the selected category, not navigation history.
                // Home cards are children of 'home' in the UI, but their documents
                // may belong to a different parent menu in the source catalog.
                const parentMenuId = documentRootMenuId(contentId);
                const docSheetName = `docs_${parentMenuId}`;
                
                if (!loadedDocumentSheets.has(docSheetName)) {
                    // Show immediate feedback instead of leaving the previous menu frozen.
                    mainContentDisplay.innerHTML = '<p role="status" class="p-4 text-gray-600">กำลังโหลดรายการเอกสาร...</p>';
                    try {
                        await ensureDocumentSheet(docSheetName);
                    } catch (error) {
                        if (navigationRequest !== latestNavigationRequest) return;
                        console.error('Failed to load document sheet.', error);
                        mainContentDisplay.innerHTML = '<div role="alert" class="p-4 border border-red-300 rounded-lg"><p class="mb-3">ไม่สามารถโหลดรายการเอกสารได้ กรุณาลองอีกครั้ง</p><button id="retryDocumentLoad" type="button" class="px-4 py-2 rounded-lg bg-emerald-600 text-white">ลองโหลดอีกครั้ง</button></div>';
                        document.getElementById('retryDocumentLoad').addEventListener('click', () => renderContent(contentId, true));
                        return;
                    }
                    if (navigationRequest !== latestNavigationRequest) return;
                }
                if (!documentData[contentId]) documentData[contentId] = [];
                await loadMenuPublishedDocuments(authSessionGeneration,firebaseBatches);
                if(navigationRequest!==latestNavigationRequest)return;
                const visibleCategoryDocuments=mergedCategoryDocuments(contentId);
                htmlContent += `<div class="km-inline-toolbar">${backButtonHtml}<button id="refreshDocumentCatalog" type="button" class="px-3 py-2 rounded-lg border border-gray-300 bg-white">↻ อัปเดตรายการเอกสาร</button><span id="refreshDocumentStatus" role="status" class="text-sm text-gray-600"></span>${Array.isArray(visibleCategoryDocuments) && visibleCategoryDocuments.length > 0 ? `<p id="documentCount" class="km-inline-count" role="status">เอกสารทั้งหมด ${visibleCategoryDocuments.length} รายการ</p>` : ''}</div>`;

                if (Array.isArray(visibleCategoryDocuments) && visibleCategoryDocuments.length > 0) {
                    // Renders a list of documents
                    htmlContent += `<h3 class="text-xl font-semibold text-gray-700 mb-4">รายการเอกสารสำหรับ ${escapeHtml(title)}</h3>`;
                    htmlContent += `<div class="km-inline-toolbar"><label for="documentSearch" class="sr-only">ค้นหาเอกสารในหมวดนี้</label><input id="documentSearch" type="search" autocomplete="off" placeholder="พิมพ์ชื่อเอกสาร..." class="p-2 border border-gray-300 rounded-lg" aria-controls="documentList" aria-describedby="documentCount"><button id="clearDocumentSearch" type="button" class="px-3 py-2 rounded-lg border border-gray-300 bg-white">ล้างคำค้นหา</button><label for="documentSort" class="sr-only">เรียงลำดับเอกสาร</label><select id="documentSort" class="p-2 border border-gray-300 rounded-lg" style="flex:0 1 160px"><option value="original">ตามลำดับเดิม</option><option value="asc">ชื่อ ก–ฮ</option><option value="desc">ชื่อ ฮ–ก</option></select><label class="inline-flex items-center gap-2"><input id="favoritesOnly" type="checkbox"> รายการโปรด</label><button id="resetDocumentFilters" type="button" class="px-3 py-2 rounded-lg border border-gray-300 bg-white">ล้างตัวกรอง</button></div>`;
                    htmlContent += `<div id="documentList" class="space-y-3">`;
                    visibleCategoryDocuments.forEach((doc, originalIndex) => {
                        htmlContent += `
                            <div class="document-item" data-original-index="${originalIndex}" data-document-name="${escapeHtml(doc.docName)}" data-document-search="${escapeHtml(String(doc.docName ?? '').toLocaleLowerCase('th'))}">
                                <span class="text-gray-800 font-medium">${escapeHtml(doc.docName)}</span>
                                <button type="button" class="btn-read" aria-label="อ่านเอกสาร ${escapeHtml(doc.docName)}" data-document-link="${escapeHtml(safeExternalUrl(doc.docUrl))}" data-document-name="${escapeHtml(doc.docName)}">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-eye" viewBox="0 0 16 16"><path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8zM1.173 8a13.133 13.133 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5c2.12 0 3.879 1.168 5.168 2.457A13.133 13.133 0 0 1 14.828 8c-.816 1.201-2.085 2.4-3.516 3.235C9.879 12.332 8.12 13.5 6 13.5 3.879 12.332 2.121 11.168.827 9.543A13.134 13.134 0 0 1 1.172 8z"/><path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM4.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0z"/></svg>
                                    <span>อ่าน</span>
                                </button>
                                <button type="button" class="btn-favorite-document" data-favorite-key="${escapeHtml(safeExternalUrl(doc.docUrl))}" data-document-name="${escapeHtml(doc.docName)}" aria-pressed="false" aria-label="เพิ่มเอกสาร ${escapeHtml(doc.docName)} ในรายการโปรด">☆ รายการโปรด</button>
                                <details class="document-more-actions">
                                    <summary aria-label="ตัวเลือกเพิ่มเติมสำหรับ ${escapeHtml(doc.docName)}">เพิ่มเติม</summary>
                                    <div class="document-more-actions-panel">
                                        <a class="btn-open-document px-3 py-2 rounded-lg border border-gray-300 inline-block" href="${escapeHtml(safeExternalUrl(doc.docUrl) || '#')}" target="_blank" rel="noopener noreferrer" aria-label="เปิดเอกสาร ${escapeHtml(doc.docName)} ในแท็บใหม่">เปิดในแท็บใหม่</a>
                                        <button type="button" class="btn-copy-document" data-document-link="${escapeHtml(safeExternalUrl(doc.docUrl))}" aria-label="คัดลอกลิงก์เอกสาร ${escapeHtml(doc.docName)}">คัดลอกลิงก์</button>
                                    </div>
                                </details>
                            </div>`;
                    });
                    htmlContent += `</div><p id="documentSearchEmpty" class="text-gray-600 mt-4 hidden" role="status">ไม่พบเอกสารที่ตรงกับคำค้นหา</p>`;
                } else {
                     htmlContent += `<p class="text-gray-600">ยังไม่มีเนื้อหาในหมวดนี้</p>`;
                }
            }
            if(currentSubMenuItem){
                if(!contentDb||firebaseSearchLoadState==='error'){
                    htmlContent += '<div role="alert" class="mt-3 p-3 border border-amber-300 rounded-lg"><p>ไม่สามารถโหลดเอกสาร Firebase ได้ในขณะนี้ เอกสารจากคลังเดิมยังใช้งานได้</p><button id="retryMenuPublished" type="button" class="mt-2 px-3 py-2 rounded-lg border border-gray-300 bg-white">ลองโหลดเอกสาร Firebase อีกครั้ง</button></div>';
                }else if(!firebaseSearchFinished){
                    htmlContent += '<div class="mt-3"><p id="menuPublishedProgress" role="status" class="text-sm text-gray-600">โหลดเอกสาร Firebase แล้ว '+firebaseSearchDocuments.length+' รายการ (ยังมีรายการเพิ่มเติม)</p><button id="loadMoreMenuPublished" type="button" class="mt-2 px-3 py-2 rounded-lg border border-gray-300 bg-white">โหลดเพิ่มเติมอีก 50 รายการ</button></div>';
                }else{
                    htmlContent += '<p role="status" class="mt-3 text-sm text-gray-600">โหลดรายการเอกสาร Firebase ครบแล้ว</p>';
                }
            }
            if (navigationRequest !== latestNavigationRequest) return;
            mainContentDisplay.innerHTML = htmlContent;
            async function requestMoreMenuPublished(button){
                if(!button||!auth.currentUser||firebaseSearchPromise)return;
                const session=authSessionGeneration,nav=latestNavigationRequest;
                button.disabled=true;button.textContent='กำลังโหลดเอกสาร…';
                await loadMenuPublishedDocuments(session,1);
                if(session!==authSessionGeneration||nav!==latestNavigationRequest)return;
                void renderContent(contentId,true,0);
            }
            document.getElementById('loadMoreMenuPublished')?.addEventListener('click',e=>void requestMoreMenuPublished(e.currentTarget));
            document.getElementById('retryMenuPublished')?.addEventListener('click',e=>void requestMoreMenuPublished(e.currentTarget));
            document.getElementById('adminDocumentCatalogButton')?.addEventListener('click', () => {
                if (!verifiedAdmin || !auth.currentUser) return;
                const panel = document.getElementById('adminDocumentCatalog');
                if (!panel) return;
                panel.hidden = !panel.hidden;
                if (panel.hidden) return;
                const search = document.getElementById('adminDocumentFilter');
                const summary = document.getElementById('adminDocumentSummary');
                const rows = document.getElementById('adminDocumentRows');
                const refresh = () => {
                    if (!verifiedAdmin || !auth.currentUser || !panel.isConnected) return;
                    const docs = Object.values(documentData).filter(Array.isArray).flat();
                    const term = search.value.trim().toLocaleLowerCase('th');
                    const matched = docs.filter(doc => String(doc.docName || '').toLocaleLowerCase('th').includes(term)).slice(0, 100);
                    summary.textContent = 'โหลดแล้ว ' + docs.length + ' รายการ · แสดง ' + matched.length + ' รายการ (สูงสุด 100)';
                    rows.replaceChildren();
                    if (!matched.length) {
                        const empty = document.createElement('p');
                        empty.textContent = 'ไม่พบเอกสารในข้อมูลที่โหลดแล้ว กรุณาเปิดหมวดเอกสารก่อนกลับมาตรวจสอบ';
                        rows.append(empty);
                    }
                    matched.forEach(doc => {
                        const item = document.createElement('div');
                        item.className = 'border rounded-lg p-3';
                        const name = document.createElement('p');
                        name.className = 'font-medium';
                        name.textContent = String(doc.docName || 'ไม่ระบุชื่อ');
                        item.append(name);
                        if (typeof doc.docUrl === 'string' && /^https:\/\//i.test(doc.docUrl)) {
                            const link = document.createElement('a');
                            link.href = doc.docUrl;
                            link.target = '_blank';
                            link.rel = 'noopener noreferrer';
                            link.className = 'text-blue-700 underline text-sm';
                            link.textContent = 'เปิดเอกสารต้นทาง';
                            item.append(link);
                        }
                        rows.append(item);
                    });
                };
                search.addEventListener('input', refresh);
                refresh();
            });
            if (contentId === 'firebase-published') {
                const status = document.getElementById('firebasePublishedStatus');
                const rows = document.getElementById('firebasePublishedRows');
                const filter = document.getElementById('firebasePublishedFilter');
                const more = document.getElementById('firebasePublishedMore');
                if (!contentDb) {
                    status.textContent = 'ไม่สามารถเชื่อมต่อ Firebase ได้';
                } else {
                    const session = authSessionGeneration;
                    const uid = auth.currentUser?.uid;
                    const pageSize = 50;
                    let cursor = null;
                    let loading = false;
                    let finished = false;
                    const docs = [];
                    const active = () => navigationRequest === latestNavigationRequest && session === authSessionGeneration && auth.currentUser?.uid === uid && rows.isConnected;
                    const render = () => {
                        if (!active()) return;
                        const term = filter.value.trim().toLocaleLowerCase('th');
                        const matches = docs.filter(item => String(item.title || '').toLocaleLowerCase('th').includes(term) || String(item.category || '').toLocaleLowerCase('th').includes(term));
                        rows.replaceChildren();
                        for (const item of matches) {
                            const article = document.createElement('article');
                            article.className = 'border rounded-lg p-3';
                            const title = document.createElement('h3');
                            title.className = 'font-semibold';
                            title.textContent = String(item.title || 'ไม่มีชื่อเอกสาร');
                            const category = document.createElement('p');
                            category.className = 'text-sm text-gray-600';
                            category.textContent = String(item.category || '');
                            const description = document.createElement('p');
                            description.textContent = String(item.description || '');
                            article.append(title, category, description);
                            if (typeof item.url === 'string' && /^https:\/\//i.test(item.url)) {
                                const link = document.createElement('a');
                                link.href = item.url;
                                link.target = '_blank';
                                link.rel = 'noopener noreferrer';
                                link.className = 'text-blue-700 underline';
                                link.textContent = 'เปิดเอกสาร';
                                article.append(link);
                            }
                            rows.append(article);
                        }
                        status.textContent = 'พบ ' + matches.length + ' รายการ จากที่โหลดแล้ว ' + docs.length + ' รายการ' + (finished ? ' (ครบแล้ว)' : ' (ยังมีหน้าถัดไป)');
                        more.hidden = finished;
                        more.disabled = loading;
                    };
                    const loadNext = async () => {
                        if (!active() || loading || finished) return;
                        loading = true;
                        more.disabled = true;
                        status.textContent = 'กำลังโหลดเอกสาร…';
                        try {
                            const base = [collection(contentDb, 'managedDocuments'), where('status', '==', 'published'), limit(pageSize)];
                            if (cursor) base.push(startAfter(cursor));
                            const snapshot = await getDocs(query(...base));
                            if (!active()) return;
                            for (const item of snapshot.docs) {
                                const data = item.data();
                                if (data.status === 'published') docs.push(data);
                            }
                            if (!snapshot.empty) cursor = snapshot.docs[snapshot.docs.length - 1];
                            finished = snapshot.size < pageSize;
                        } catch (error) {
                            if (active()) status.textContent = 'โหลดเอกสารไม่สำเร็จ (' + (error?.code || 'unknown') + ') กรุณาลองอีกครั้ง';
                            return;
                        } finally {
                            loading = false;
                            if (active()) more.disabled = false;
                        }
                        render();
                    };
                    filter.addEventListener('input', render);
                    more.addEventListener('click', () => void loadNext());
                    void loadNext();
                }
            }
            document.getElementById('editAboutMenu')?.addEventListener('click', openAboutEditor);
            if (contentId === 'about') void loadPublishedAbout(navigationRequest);
            const homeSearchForm = document.getElementById('homeDocumentSearchForm');
            homeSearchForm?.addEventListener('submit', async event => {
                event.preventDefault();
                const query = document.getElementById('homeDocumentSearch').value.trim();
                if (!query) return;
                historyStack = ['global-search'];
                const requestedNavigation = latestNavigationRequest + 1;
                await renderContent('global-search');
                // A later navigation must never receive this search's query.
                if (latestNavigationRequest !== requestedNavigation ||
                    historyStack[historyStack.length - 1] !== 'global-search') return;
                const search = document.getElementById('globalDocumentSearch');
                if (search) {
                    search.value = query;
                    renderGlobalDocumentSearch();
                    search.focus();
                }
            });
            if (contentId === 'global-search') {
                document.getElementById('loadMoreFirebaseSearch')?.addEventListener('click', () => void loadFirebaseSearchDocuments());
                document.getElementById('globalDocumentSearch')?.addEventListener('input', renderGlobalDocumentSearch);
                document.getElementById('globalLegalStatusFilter')?.addEventListener('change', renderGlobalDocumentSearch);
                document.getElementById('globalYearFilter')?.addEventListener('input', renderGlobalDocumentSearch);
                document.getElementById('globalTagFilter')?.addEventListener('input', renderGlobalDocumentSearch);
                renderGlobalDocumentSearch();
                // An explicit cross-category search should search every sheet, even if
                // optional background prefetch has been disabled in Settings.
                const searchSession = authSessionGeneration;
                globalSearchFailedSheets.clear();
                const retryButton = document.getElementById('retryGlobalSearch');
                const loadSearchSheets = sheets => {
                    if (!sheets.length) { renderGlobalDocumentSearch(); return; }
                    let next = 0;
                    retryButton.disabled = true;
                    const loadMore = async () => {
                        while (next < sheets.length && searchSession === authSessionGeneration &&
                            historyStack[historyStack.length - 1] === 'global-search') {
                            const sheet = sheets[next++];
                            try {
                                await ensureDocumentSheet(sheet, searchSession);
                                globalSearchFailedSheets.delete(sheet);
                            } catch (error) {
                                globalSearchFailedSheets.add(sheet);
                                console.warn('Search catalog unavailable:', sheet, error);
                            }
                            if (searchSession === authSessionGeneration &&
                                historyStack[historyStack.length - 1] === 'global-search') renderGlobalDocumentSearch();
                        }
                    };
                    void Promise.all([loadMore(), loadMore()]).finally(() => {
                        if (searchSession !== authSessionGeneration ||
                            historyStack[historyStack.length - 1] !== 'global-search') return;
                        retryButton.disabled = false;
                        renderGlobalDocumentSearch();
                    });
                };
                retryButton.addEventListener('click', () => {
                    loadSearchSheets([...globalSearchFailedSheets].filter(sheet => !loadedDocumentSheets.has(sheet)));
                });
                const missing = [...new Set(mainMenuData.map(item => item.menuId)
                    .filter(id => typeof id === 'string' && id !== 'settings' && id !== 'about'))]
                    .map(id => 'docs_' + id).filter(sheet => !loadedDocumentSheets.has(sheet));
                loadSearchSheets(missing);
            }
            if (contentId === 'reader-recent' || contentId === 'reader-later') {
                document.getElementById('readerLibrarySearch')?.addEventListener('input', renderReaderWorkspace);
                document.getElementById('syncWorkspaceBtn')?.addEventListener('click', () => void syncReaderWorkspaceWithCloud());
                document.getElementById('exportNotesMdBtn')?.addEventListener('click', () => {
                    downloadTextFile('lawland-notes.md', exportReaderWorkspaceMarkdown(readReaderState()), 'text/markdown;charset=utf-8');
                });
                document.getElementById('exportWorkspaceJsonBtn')?.addEventListener('click', () => {
                    downloadTextFile('lawland-workspace-backup.json', exportReaderWorkspaceJson(readReaderState()), 'application/json;charset=utf-8');
                });
                document.getElementById('importWorkspaceJsonInput')?.addEventListener('change', async (ev) => {
                    const file = ev.target.files?.[0];
                    if (!file) return;
                    const statusEl = document.getElementById('workspaceSyncStatus');
                    const parsed = parseImportedWorkspaceJson(await file.text());
                    if (!parsed.ok) { if (statusEl) statusEl.textContent = parsed.error; return; }
                    const merged = mergeReaderWorkspaces(readReaderState(), parsed.state);
                    writeReaderState(merged);
                    renderReaderWorkspace();
                    if (statusEl) statusEl.textContent = 'นำเข้าไฟล์สำรองและรวมข้อมูลสำเร็จแล้ว';
                    ev.target.value = '';
                });
                renderReaderWorkspace();
                scheduleAutoWorkspaceSync();
            }
            if (contentId === 'km-quickcards') {
                const qHost = document.getElementById('kmQuickCardsHost');
                if (qHost) {
                    kmArticleHubMode = ARTICLE_HUB_MODES.TOOLKIT;
                    renderActionableToolkit(qHost);
                    const tk = document.getElementById('kmActionableToolkit');
                    if (tk) { tk.hidden = false; tk.open = true; }
                }
                return;
            }
            if (contentId === 'km-articles') {
                document.getElementById('inAppArticleForm')?.addEventListener('submit', (e) => { e.preventDefault(); void submitInAppArticle(); });
                document.querySelectorAll('.km-fmt-btn').forEach(btn => btn.addEventListener('click', () => {
                    const ta = document.getElementById('inAppArticleBody');
                    if (!ta) return;
                    const res = applyMarkdownFormat(ta.value, ta.selectionStart, ta.selectionEnd, btn.dataset.fmt);
                    ta.value = res.value;
                    ta.focus();
                    ta.setSelectionRange(res.cursorStart, res.cursorEnd);
                }));
                document.getElementById('kmArticleSearch')?.addEventListener('input', renderKmArticlesView);
                document.getElementById('kmArticleKindFilter')?.addEventListener('change', renderKmArticlesView);
                renderKmArticlesView();
                const session = authSessionGeneration;
                void loadPublishedKmArticles(session).then(() => {
                    if (session === authSessionGeneration && historyStack[historyStack.length - 1] === 'km-articles') {
                        renderKmArticlesView();
                    }
                });
            }
            if (contentId === 'km-assistant') {
                document.getElementById('kmAiAskBtn')?.addEventListener('click', () => void runKmLegalAssistant());
                document.getElementById('kmAiQuestion')?.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') { e.preventDefault(); void runKmLegalAssistant(); }
                });
            }
            if (contentId === 'km-qa') {
                document.getElementById('qaAskForm')?.addEventListener('submit', (e) => { e.preventDefault(); void submitLegalQuestion(); });
                document.getElementById('qaSearch')?.addEventListener('input', renderLegalQaView);
                document.getElementById('qaStatusFilter')?.addEventListener('change', renderLegalQaView);
                renderLegalQaView();
                const session = authSessionGeneration;
                void loadLegalQuestions(session).then(() => {
                    if (session === authSessionGeneration && historyStack[historyStack.length - 1] === 'km-qa') renderLegalQaView();
                });
            }

            const refreshButton = document.getElementById('refreshDocumentCatalog');
            if (refreshButton) {
                refreshButton.addEventListener('click', async () => {
                    const status = document.getElementById('refreshDocumentStatus');
                    const parentMenuId = documentRootMenuId(contentId);
                    const session = authSessionGeneration;
                    refreshButton.disabled = true;
                    status.textContent = 'กำลังอัปเดตรายการ...';
                    try {
                        const updated = await refreshDocumentSheet('docs_' + parentMenuId, parentMenuId, session);
                        if (!updated || session !== authSessionGeneration || navigationRequest !== latestNavigationRequest) return;
                        await renderContent(contentId, true);
                        document.getElementById('refreshDocumentStatus').textContent = 'อัปเดตรายการล่าสุดแล้ว';
                    } catch (error) {
                        if (navigationRequest !== latestNavigationRequest) return;
                        status.textContent = 'อัปเดตไม่สำเร็จ รายการเดิมยังใช้งานได้';
                        refreshButton.disabled = false;
                    }
                });
            }

            // Attach event listener to back button
            const backButton = document.getElementById('backButton');
            if (backButton) {
                backButton.addEventListener('click', function() {
                    historyStack.pop();
                    const previousId = historyStack[historyStack.length - 1];
                    renderContent(previousId, true);
                });
            }

            // Restore original sorting and remove all search/favorites filters.
            const resetDocumentFilters = document.getElementById('resetDocumentFilters');
            resetDocumentFilters?.addEventListener('click', () => {
                const search = document.getElementById('documentSearch');
                const favorites = document.getElementById('favoritesOnly');
                const sort = document.getElementById('documentSort');
                if (search) search.value = '';
                if (favorites) favorites.checked = false;
                if (sort) {
                    sort.value = 'original';
                    sort.dispatchEvent(new Event('change'));
                }
                search?.dispatchEvent(new Event('input'));
                search?.focus();
            });

            // Filter visible submenu cards without requesting more data.
            const menuSearch = document.getElementById('menuSearch');
            document.getElementById('clearMenuSearch')?.addEventListener('click', () => {
                if (!menuSearch) return;
                menuSearch.value = '';
                menuSearch.dispatchEvent(new Event('input'));
                menuSearch.focus();
            });
            menuSearch?.addEventListener('input', () => {
                const query = menuSearch.value.trim();
                const clearMenuButton = document.getElementById('clearMenuSearch');
                if (clearMenuButton && contentId === 'home') clearMenuButton.hidden = !query;
                let visible = 0;
                mainContentDisplay.querySelectorAll('#subMenuGrid .menu-card').forEach(card => {
                    const matches = matchesSearchTerms(card.dataset.menuSearch, query);
                    if (!matches && card.contains(document.activeElement)) menuSearch.focus();
                    card.hidden = !matches;
                    card.tabIndex = matches ? 0 : -1;
                    if (matches) visible++;
                });
                document.getElementById('menuSearchEmpty').classList.toggle('hidden', visible !== 0);
                document.getElementById('menuCount').textContent = query
                    ? `พบ ${visible} จาก ${mainContentDisplay.querySelectorAll('#subMenuGrid .menu-card').length} หมวด`
                    : `หมวดทั้งหมด ${visible} รายการ`;
            });

            // Sort only the currently rendered items; preserve original source order.
            const documentSort = document.getElementById('documentSort');
            if (documentSort) {
                documentSort.value = appSettings.documentSort;
                documentSort.addEventListener('change', () => {
                    const list = document.getElementById('documentList');
                    const items = [...list.querySelectorAll('.document-item')];
                    const collator = new Intl.Collator('th', { sensitivity: 'base', numeric: true });
                    items.sort((a, b) => {
                        if (documentSort.value === 'original') return Number(a.dataset.originalIndex) - Number(b.dataset.originalIndex);
                        const comparison = collator.compare(a.dataset.documentName, b.dataset.documentName);
                        return documentSort.value === 'desc' ? -comparison : comparison;
                    });
                    items.forEach(item => list.appendChild(item));
                });
                if (documentSort.value !== 'original') documentSort.dispatchEvent(new Event('change'));
            }

            // Escape clears the current filter; slash focuses the document search.
            if (documentSearchShortcutHandler) {
                document.removeEventListener('keydown', documentSearchShortcutHandler);
                documentSearchShortcutHandler = null;
            }
            const activeDocumentSearch = document.getElementById('documentSearch');
            if (activeDocumentSearch) {
                documentSearchShortcutHandler = event => {
                    if (event.key === 'Escape' && document.activeElement === activeDocumentSearch) {
                        activeDocumentSearch.value = '';
                        activeDocumentSearch.dispatchEvent(new Event('input'));
                        activeDocumentSearch.blur();
                    } else if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey &&
                               !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)) {
                        event.preventDefault();
                        activeDocumentSearch.focus();
                    }
                };
                document.addEventListener('keydown', documentSearchShortcutHandler);
            }

            // Favorites are in-memory only: no account data is persisted or shared.
            const favoriteButtons = [...mainContentDisplay.querySelectorAll('.btn-favorite-document')];
            const favoritesOnly = document.getElementById('favoritesOnly');
            const refreshFavorites = () => {
                favoriteButtons.forEach(button => {
                    const selected = !!button.dataset.favoriteKey && favoriteDocumentLinks.has(button.dataset.favoriteKey);
                    button.setAttribute('aria-pressed', String(selected));
                    button.setAttribute('aria-label', `${selected ? 'นำออกจาก' : 'เพิ่มใน'}รายการโปรด: ${button.dataset.documentName}`);
                    button.textContent = selected ? '★ รายการโปรด' : '☆ รายการโปรด';
                });
                documentSearch?.dispatchEvent(new Event('input'));
            };
            favoriteButtons.forEach(button => button.addEventListener('click', () => {
                const key = button.dataset.favoriteKey;
                if (!key) {
                    showMessage('ลิงก์เอกสารไม่ถูกต้องหรือไม่รองรับ', 'error');
                    return;
                }
                if (favoriteDocumentLinks.has(key)) favoriteDocumentLinks.delete(key);
                else favoriteDocumentLinks.add(key);
                refreshFavorites();
            }));
            favoritesOnly?.addEventListener('change', refreshFavorites);

            // Search only the currently rendered category; no network requests.
            const documentSearch = document.getElementById('documentSearch');
            if (documentSearch) {
                document.getElementById('clearDocumentSearch')?.addEventListener('click', () => {
                    documentSearch.value = '';
                    documentSearch.dispatchEvent(new Event('input'));
                    documentSearch.focus();
                });
                documentSearch.addEventListener('input', () => {
                    const query = documentSearch.value.trim();
                    let visible = 0;
                    mainContentDisplay.querySelectorAll('#documentList .document-item').forEach(item => {
                        const favoriteKey = item.querySelector('.btn-favorite-document')?.dataset.favoriteKey;
                        const matches = matchesSearchTerms(item.dataset.documentSearch, query) &&
                            (!favoritesOnly?.checked || (!!favoriteKey && favoriteDocumentLinks.has(favoriteKey)));
                        if (!matches && item.contains(document.activeElement)) documentSearch.focus();
                        item.hidden = !matches;
                        if (matches) visible++;
                    });
                    const emptyState = document.getElementById('documentSearchEmpty');
                    emptyState.classList.toggle('hidden', visible !== 0);
                    emptyState.textContent = favoritesOnly?.checked
                        ? 'ไม่พบรายการโปรดที่ตรงกับตัวกรอง'
                        : 'ไม่พบเอกสารที่ตรงกับคำค้นหา';
                    const total = mainContentDisplay.querySelectorAll('#documentList .document-item').length;
                    document.getElementById('documentCount').textContent = (query || favoritesOnly?.checked)
                        ? `พบ ${visible} จาก ${total} รายการ`
                        : `เอกสารทั้งหมด ${total} รายการ`;
                });
            }

            // Open supported external documents inside an accessible modal.
            mainContentDisplay.querySelectorAll('.btn-read').forEach(button => {
                button.addEventListener('click', () => {
                    openDocumentViewer(button.dataset.documentName, button.dataset.documentLink);
                });
            });

            // Disable invalid external anchors rather than navigating to '#'.
            mainContentDisplay.querySelectorAll('.btn-open-document').forEach(link => {
                if (link.getAttribute('href') === '#') {
                    link.removeAttribute('href');
                    link.setAttribute('aria-disabled', 'true');
                    link.addEventListener('click', event => {
                        event.preventDefault();
                        showMessage('ลิงก์เอกสารไม่ถูกต้องหรือไม่รองรับ', 'error');
                    });
                }
            });

            // Copy only validated external links. Never copy unsafe schemes.
            mainContentDisplay.querySelectorAll('.btn-copy-document').forEach(button => {
                button.addEventListener('click', async () => {
                    const safeLink = safeExternalUrl(button.dataset.documentLink);
                    if (!safeLink) {
                        showMessage('ลิงก์เอกสารไม่ถูกต้องหรือไม่รองรับ', 'error');
                        return;
                    }
                    try {
                        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
                        await navigator.clipboard.writeText(safeLink);
                        showMessage('คัดลอกลิงก์เอกสารแล้ว', 'success');
                    } catch {
                        showMessage('ไม่สามารถคัดลอกลิงก์ได้ กรุณาใช้ปุ่มอ่านเอกสาร', 'error');
                    }
                });
            });

            // Attach event listener for theme selector
            const themeSelector = document.getElementById('theme-selector');
            if (themeSelector) {
                themeSelector.addEventListener('click', function(e) {
                    if (e.target.tagName === 'BUTTON') {
                        const themeName = e.target.dataset.theme;
                        applyTheme(themeName);
                    }
                });
                updateActiveThemeButton();
            }
            if (contentId === 'settings') {
                for (const [id, key] of [['settingFontSize', 'fontSize'], ['settingDensity', 'density'], ['settingDocumentSort', 'documentSort']]) {
                    const input = document.getElementById(id);
                    input.value = appSettings[key];
                    input.addEventListener('change', () => saveSettings({ [key]: input.value }));
                }
                const prefetch = document.getElementById('settingPrefetch');
                prefetch.checked = appSettings.prefetch;
                prefetch.addEventListener('change', () => {
                    saveSettings({ prefetch: prefetch.checked });
                    documentPrefetchGeneration++;
                    if (prefetch.checked) beginDocumentPrefetch();
                });
                const cacheStatus = document.getElementById('settingCacheStatus');
                const showCacheStatus = () => {
                    cacheStatus.textContent = 'รายการเอกสารที่เก็บในหน่วยความจำ: ' + loadedDocumentSheets.size + ' หมวดหลัก';
                };
                showCacheStatus();
                document.getElementById('settingClearDocumentCache').addEventListener('click', () => {
                    documentPrefetchGeneration++;
                    documentCacheGeneration++;
                    loadedDocumentSheets.clear();
                    pendingDocumentSheets.clear();
                    documentData = Object.create(null);
                    showCacheStatus();
                    if (appSettings.prefetch) beginDocumentPrefetch();
                });
                const readerStatus = document.getElementById('settingReaderStatus');
                const privacyMessage = document.getElementById('settingPrivacyMessage');
                const updateReaderStatus = () => {
                    const state = readReaderState();
                    readerStatus.textContent = 'อ่านล่าสุด ' + state.recent.length + ' รายการ · อ่านภายหลัง ' + state.later.length +
                        ' รายการ · บันทึก ' + Object.keys(state.notes).length + ' รายการ';
                };
                updateReaderStatus();
                for (const [buttonId, field, label] of [
                    ['settingClearRecent', 'recent', 'ประวัติอ่านล่าสุด'],
                    ['settingClearLater', 'later', 'รายการอ่านภายหลัง'],
                    ['settingClearNotes', 'notes', 'บันทึกส่วนตัวทั้งหมด']
                ]) {
                    document.getElementById(buttonId).addEventListener('click', () => {
                        if (!window.confirm('ต้องการลบ' + label + ' จากอุปกรณ์นี้หรือไม่? ไม่สามารถย้อนกลับได้')) return;
                        const state = readReaderState();
                        state[field] = field === 'notes' ? {} : [];
                        if (!writeReaderState(state)) {
                            privacyMessage.textContent = 'ไม่สามารถบันทึกการเปลี่ยนแปลงได้';
                            return;
                        }
                        updateReaderStatus();
                        privacyMessage.textContent = 'ลบ' + label + ' แล้ว';
                    });
                }
                document.getElementById('settingReset').addEventListener('click', () => {
                    localStorage.removeItem(SETTINGS_KEY);
                    appSettings = { ...SETTINGS_DEFAULTS };
                    applyDisplaySettings();
                    document.getElementById('settingFontSize').value = appSettings.fontSize;
                    document.getElementById('settingDensity').value = appSettings.density;
                    document.getElementById('settingDocumentSort').value = appSettings.documentSort;
                    prefetch.checked = appSettings.prefetch;
                    documentPrefetchGeneration++;
                    beginDocumentPrefetch();
                });
            }
        }

        // Pure search predicate shared by menu cards and document titles.
        function matchesSearchTerms(source, query) {
            const haystack = String(source ?? '').toLocaleLowerCase('th');
            const terms = String(query ?? '').trim().toLocaleLowerCase('th').split(/\s+/).filter(Boolean);
            return terms.every(term => haystack.includes(term));
        }

        function updateSidebarActiveLink() {
            let activeId = 'home'; // Default to 'home'
            if (historyStack.length > 0) {
                // The top-level menu is always the first item in the history stack
                activeId = historyStack[0];
            }

            document.querySelectorAll('.sidebar-nav a').forEach(link => {
                if (link.dataset.contentId === activeId) {
                    link.classList.add('active');
                } else {
                    link.classList.remove('active');
                }
            });
        }
        
        async function initApp(sessionGeneration = authSessionGeneration) {
            loadTheme();
            applyDisplaySettings();
            mainContentDisplay.innerHTML = '<p>กำลังโหลดข้อมูลเมนู...</p>';
            
            try {
                const [mainMenus, subMenus] = await Promise.all([
                    fetchData('MainMenu'),
                    fetchData('SubMenu')
                ]);
                
                if (sessionGeneration !== authSessionGeneration) return;
                if (mainMenus.length > 0 && subMenus.length > 0) {
                    const overrides=await loadPublishedMenuOverrides(sessionGeneration);
                    if(sessionGeneration!==authSessionGeneration)return;
                    const catalog=mergeMenuCatalog(mainMenus,subMenus,overrides);
                    buildDataStructures(catalog.mainMenus,catalog.subMenus);
                    renderSidebar();
                    renderAdminWorkspace();
                    renderContent('home');
                    if (appSettings.prefetch) beginDocumentPrefetch(sessionGeneration);
                } else {
                    throw new Error("ข้อมูลหลัก (MainMenu หรือ SubMenu) ที่ได้รับจาก Google Sheets ว่างเปล่า");
                }
            } catch (error) {
                if (sessionGeneration !== authSessionGeneration) return;
                console.error("Failed to initialize from Google Sheets.", error);
                showMessage('เกิดข้อผิดพลาดในการโหลดข้อมูลจากชีท', 'error');
                mainContentDisplay.innerHTML = '<div role="alert" class="p-4 border border-red-300 rounded-lg"><p class="text-red-700 mb-3">ไม่สามารถโหลดข้อมูลหลักได้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p><button id="retryAppInit" type="button" class="px-4 py-2 rounded-lg bg-emerald-600 text-white">ลองโหลดข้อมูลใหม่</button></div>';
                document.getElementById('retryAppInit').addEventListener('click', () => initApp(authSessionGeneration));
            }
        }
        
        // --- EVENT LISTENERS ---
        // Note: 'DOMContentLoaded' is handled by the script type="module" execution flow somewhat, 
        // but 'onAuthStateChanged' is our main trigger now.
        // We do NOT add DOMContentLoaded -> initApp anymore.

        // Event delegation for dynamically created menu cards
        mainContentDisplay.addEventListener('keydown', function(e) {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const target = e.target.closest('.menu-card');
            if (!target || target !== e.target || target.hidden || !target.dataset.menuItem) return;
            e.preventDefault();
            renderContent(target.dataset.menuItem);
        });

        mainContentDisplay.addEventListener('click', function(e) {
            const target = e.target.closest('.menu-card');
            if (target && !target.hidden && target.dataset.menuItem) {
                e.preventDefault();
                const clickedMenuItemId = target.dataset.menuItem;
                renderContent(clickedMenuItemId);
            }
        });


        // Collapsible desktop sidebar + modern topbar quick controls
        (function initSidebarAndTopbarControls() {
            const collapseBtn = document.getElementById('sidebarCollapseBtn');
            const sidebarEl = document.getElementById('sidebar');
            const STORAGE_KEY = 'lawland_sidebar_collapsed';
            const applyCollapsed = (collapsed) => {
                if (!sidebarEl) return;
                sidebarEl.classList.toggle('collapsed', collapsed);
                if (collapseBtn) collapseBtn.setAttribute('aria-expanded', String(!collapsed));
            };
            try {
                if (localStorage.getItem(STORAGE_KEY) === '1') applyCollapsed(true);
            } catch {}
            if (collapseBtn && sidebarEl) {
                collapseBtn.addEventListener('click', () => {
                    const next = !sidebarEl.classList.contains('collapsed');
                    applyCollapsed(next);
                    try { localStorage.setItem(STORAGE_KEY, next ? '1' : '0'); } catch {}
                });
            }
            const quickThemeBtn = document.getElementById('quickThemeToggleBtn');
            if (quickThemeBtn) {
                quickThemeBtn.addEventListener('click', () => {
                    const active = localStorage.getItem('document_system_theme') || 'mint';
                    const next = active === 'dark' ? (localStorage.getItem('lawland_last_light_theme') || 'mint') : 'dark';
                    if (active !== 'dark') {
                        try { localStorage.setItem('lawland_last_light_theme', active); } catch {}
                    }
                    applyTheme(next);
                });
            }
            const menuBtn = document.getElementById('topbarMenuBtn');
            const menuPopover = document.getElementById('topbarMenuPopover');
            const closeMenu = () => {
                if (!menuPopover || !menuBtn) return;
                menuPopover.classList.add('hidden');
                menuBtn.setAttribute('aria-expanded', 'false');
            };
            if (menuBtn && menuPopover) {
                menuBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    closeMenu();
                    if (typeof renderContent === 'function') renderContent('settings');
                });
                document.addEventListener('click', (e) => {
                    if (!menuPopover.contains(e.target) && !menuBtn.contains(e.target)) closeMenu();
                });
                document.addEventListener('keydown', (e) => {
                    if (e.key === 'Escape') closeMenu();
                });
            }
            const quickSettingsBtn = document.getElementById('quickSettingsBtn');
            if (quickSettingsBtn) {
                quickSettingsBtn.addEventListener('click', () => {
                    closeMenu();
                    if (typeof renderContent === 'function') renderContent('settings');
                });
            }
            if (quickThemeBtn) {
                quickThemeBtn.addEventListener('click', closeMenu);
            }
            const quickSepiaBtn = document.getElementById('quickSepiaThemeBtn');
            if (quickSepiaBtn) {
                quickSepiaBtn.addEventListener('click', () => {
                    const current = normalizeReadingTheme(document.documentElement.dataset.readingTheme || 'light');
                    const next = current === 'sepia' ? 'light' : 'sepia';
                    document.documentElement.dataset.readingTheme = next;
                    try { localStorage.setItem('lawland_reading_theme', next); } catch {}
                    showToast(next === 'sepia' ? 'เปิดโหมดถนอมสายตาแล้ว' : 'กลับสู่โหมดสีปกติแล้ว');
                    closeMenu();
                });
            }
            const quickFocusBtn = document.getElementById('quickFocusModeBtn');
            if (quickFocusBtn) {
                quickFocusBtn.addEventListener('click', () => {
                    toggleReadingFocusMode();
                    closeMenu();
                });
            }
            document.getElementById('topbarQuickSearchBtn')?.addEventListener('click', () => openCommandPalette());
            const kmNotifications = [];
            function renderNotificationsPopover() {
                const pop = document.getElementById('topbarNotifPopover');
                const badge = document.getElementById('topbarNotifBadge');
                const unread = countUnreadNotifications(kmNotifications);
                if (badge) {
                    badge.textContent = unread > 0 ? String(unread) : '';
                    badge.hidden = unread === 0;
                }
                if (!pop) return;
                pop.replaceChildren();
                const head = document.createElement('div');
                head.className = 'km-notif-head';
                const title = document.createElement('strong');
                title.textContent = 'แจ้งเตือน';
                head.append(title);
                if (unread > 0) {
                    const markBtn = document.createElement('button');
                    markBtn.type = 'button';
                    markBtn.className = 'km-notif-clear';
                    markBtn.textContent = 'อ่านทั้งหมด';
                    markBtn.addEventListener('click', () => {
                        kmNotifications.forEach((n) => { n.read = true; });
                        renderNotificationsPopover();
                    });
                    head.append(markBtn);
                }
                pop.append(head);
                if (!kmNotifications.length) {
                    const empty = document.createElement('p');
                    empty.className = 'km-notif-empty';
                    empty.textContent = 'ยังไม่มีการแจ้งเตือนใหม่';
                    pop.append(empty);
                    return;
                }
                kmNotifications.slice(0, 8).forEach((n) => {
                    const itemBtn = document.createElement('button');
                    itemBtn.type = 'button';
                    itemBtn.className = 'km-notif-item' + (n.read ? '' : ' unread');
                    itemBtn.textContent = n.title;
                    itemBtn.addEventListener('click', () => {
                        n.read = true;
                        pop.classList.add('hidden');
                        renderNotificationsPopover();
                        if (n.targetView && typeof renderContent === 'function') renderContent(n.targetView);
                    });
                    pop.append(itemBtn);
                });
            }
            const notifBtn = document.getElementById('topbarNotifBtn');
            const notifPop = document.getElementById('topbarNotifPopover');
            if (notifBtn && notifPop) {
                notifBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    closeMenu();
                    const opening = notifPop.classList.contains('hidden');
                    notifPop.classList.toggle('hidden', !opening);
                    notifBtn.setAttribute('aria-expanded', String(opening));
                    if (opening) renderNotificationsPopover();
                });
                document.addEventListener('click', (e) => {
                    if (!notifPop.contains(e.target) && !notifBtn.contains(e.target)) {
                        notifPop.classList.add('hidden');
                        notifBtn.setAttribute('aria-expanded', 'false');
                    }
                });
            }
            document.getElementById('readerReportIssueBtn')?.addEventListener('click', () => {
                const title = document.getElementById('documentViewerTitle')?.textContent || 'เอกสาร';
                const checked = validateIssueReport({ kind: 'broken_link', targetTitle: title, reporterName: currentUser?.email || 'ผู้ใช้งาน' });
                if (!checked.ok) { showToast(checked.errors[0]); return; }
                kmNotifications.unshift(buildNotification({ type: 'report_sent', title: 'ส่งแจ้งลิงก์เสีย: ' + checked.payload.targetTitle, targetView: 'home' }));
                renderNotificationsPopover();
                showToast('ส่งแจ้งลิงก์เสียถึงผู้ดูแลระบบเรียบร้อยแล้ว');
            });
            try {
                const savedReadTheme = normalizeReadingTheme(localStorage.getItem('lawland_reading_theme'));
                if (savedReadTheme === 'sepia') document.documentElement.dataset.readingTheme = 'sepia';
            } catch {}
        })();

        // Phase E: Breadcrumbs, Mobile Bottom Nav, Ctrl+K Command Palette, Offline Banner & Scroll-to-Top
        function renderBreadcrumbs() {
            const nav = document.getElementById('kmBreadcrumb');
            if (!nav) return;
            const crumbs = buildBreadcrumbs(historyStack, { mainMenuData, subMenuData });
            nav.replaceChildren();
            if (crumbs.length <= 1) {
                nav.hidden = true;
                return;
            }
            nav.hidden = false;
            crumbs.forEach((crumb, idx) => {
                if (idx > 0) {
                    const sep = document.createElement('span');
                    sep.className = 'km-breadcrumb-sep';
                    sep.setAttribute('aria-hidden', 'true');
                    sep.textContent = '›';
                    nav.append(sep);
                }
                if (crumb.isCurrent) {
                    const cur = document.createElement('span');
                    cur.className = 'km-breadcrumb-current';
                    cur.setAttribute('aria-current', 'page');
                    cur.textContent = crumb.label;
                    nav.append(cur);
                } else {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'km-breadcrumb-link';
                    btn.textContent = crumb.label;
                    btn.addEventListener('click', () => {
                        historyStack = historyStack.slice(0, crumb.index + 1);
                        renderContent(crumb.id, true);
                    });
                    nav.append(btn);
                }
            });
        }

        function updateMobileBottomNav(contentId) {
            const activeTab = resolveMobileNavTab(contentId);
            document.querySelectorAll('#mobileBottomNav [data-mobile-nav]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.mobileNav === activeTab);
            });
        }

        function toggleReadingFocusMode(forceState) {
            const next = typeof forceState === 'boolean' ? forceState : !document.body.classList.contains('km-focus-mode');
            document.body.classList.toggle('km-focus-mode', next);
            let exitBtn = document.getElementById('kmFocusExitBtn');
            if (next && !exitBtn) {
                exitBtn = document.createElement('button');
                exitBtn.id = 'kmFocusExitBtn';
                exitBtn.type = 'button';
                exitBtn.className = 'km-focus-exit-btn';
                exitBtn.textContent = '✕ ออกจากโหมดโฟกัส';
                exitBtn.addEventListener('click', () => toggleReadingFocusMode(false));
                document.body.append(exitBtn);
            }
            if (exitBtn) exitBtn.hidden = !next;
        }

        function renderCommandPaletteResults() {
            const input = document.getElementById('kmCommandInput');
            const list = document.getElementById('kmCommandResults');
            if (!input || !list) return;
            const navItems = searchCommandItems(input.value, { mainMenus: mainMenuData, subMenus: subMenuData });
            const unified = searchUnifiedQuickItems(input.value, {
                shortcuts: navItems.map(x => ({ id: x.id, title: x.title, group: x.group })),
                articles: kmArticlesCache || [],
                questions: legalQuestionsCache || [],
            });
            const glossaryHits = input.value.trim() ? searchGlossary(input.value).slice(0, 3) : [];
            const items = [
                ...glossaryHits.map(g => ({ id: g.term, title: g.term + ' — ' + g.desc, group: 'ศัพท์กฎหมาย', kind: 'glossary' })),
                ...unified.map(x => ({ id: x.id, title: x.title, group: x.badge, kind: x.kind })),
            ];
            list.replaceChildren();
            if (!items.length) {
                const empty = document.createElement('p');
                empty.className = 'km-command-empty';
                empty.textContent = 'ไม่พบหมวดหมู่หรือเครื่องมือที่ตรงกับคำค้นหา';
                list.append(empty);
                return;
            }
            const frag = document.createDocumentFragment();
            items.forEach(item => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'km-command-item';
                btn.setAttribute('role', 'option');
                const title = document.createElement('span');
                title.className = 'km-command-title';
                title.textContent = item.title;
                const group = document.createElement('small');
                group.className = 'km-command-group';
                group.textContent = item.group;
                btn.append(title, group);
                btn.addEventListener('click', () => {
                    const dlg = document.getElementById('kmCommandPalette');
                    if (dlg?.open) dlg.close();
                    if (item.kind === 'article') {
                        historyStack = ['km-articles'];
                        renderContent('km-articles');
                    } else if (item.kind === 'qa') {
                        historyStack = ['km-qa'];
                        renderContent('km-qa');
                    } else {
                        historyStack = [item.id];
                        renderContent(item.id);
                    }
                });
                frag.append(btn);
            });
            list.append(frag);
        }

        function openCommandPalette() {
            const dlg = document.getElementById('kmCommandPalette');
            const input = document.getElementById('kmCommandInput');
            if (!dlg || !input) return;
            input.value = '';
            renderCommandPaletteResults();
            if (!dlg.open && typeof dlg.showModal === 'function') dlg.showModal();
            input.focus();
        }

        document.getElementById('quickCommandPaletteBtn')?.addEventListener('click', () => {
            document.getElementById('topbarMenuPopover')?.classList.add('hidden');
            document.getElementById('topbarMenuBtn')?.setAttribute('aria-expanded', 'false');
            openCommandPalette();
        });
        let commandFocusIndex = -1;
        document.getElementById('kmCommandInput')?.addEventListener('input', () => {
            commandFocusIndex = -1;
            renderCommandPaletteResults();
        });
        document.getElementById('kmCommandInput')?.addEventListener('keydown', (e) => {
            const items = [...document.querySelectorAll('#kmCommandResults .km-command-item')];
            if (!items.length) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
                e.preventDefault();
                commandFocusIndex = nextListFocusIndex(commandFocusIndex, e.key, items.length);
                items.forEach((el, idx) => el.classList.toggle('is-focused', idx === commandFocusIndex));
                items[commandFocusIndex]?.scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'Enter' && commandFocusIndex >= 0 && items[commandFocusIndex]) {
                e.preventDefault();
                items[commandFocusIndex].click();
            }
        });
        document.getElementById('kmCommandClose')?.addEventListener('click', () => {
            const dlg = document.getElementById('kmCommandPalette');
            if (dlg?.open) dlg.close();
        });
        document.getElementById('kmCommandPalette')?.addEventListener('click', (e) => {
            if (e.target === e.currentTarget && e.currentTarget.open) e.currentTarget.close();
        });
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                openCommandPalette();
            }
        });

        document.querySelectorAll('#mobileBottomNav [data-mobile-nav]').forEach(btn => {
            btn.addEventListener('click', () => {
                const target = btn.dataset.mobileNav;
                if (!target) return;
                historyStack = [target];
                renderContent(target);
            });
        });

        // Live network status banner
        function updateNetworkBanner() {
            const banner = document.getElementById('networkStatusBanner');
            if (!banner) return;
            if (navigator.onLine === false) {
                banner.textContent = 'ไม่มีการเชื่อมต่ออินเทอร์เน็ต — เอกสารที่โหลดไว้และโน้ตในเครื่องยังเปิดดูได้';
                banner.hidden = false;
            } else {
                banner.hidden = true;
                banner.textContent = '';
            }
        }
        window.addEventListener('offline', updateNetworkBanner);
        window.addEventListener('online', updateNetworkBanner);
        updateNetworkBanner();

        // Floating Back-to-Top button
        const scrollContainer = document.querySelector('.content-area');
        const scrollTopBtn = document.getElementById('scrollTopBtn');
        if (scrollContainer && scrollTopBtn) {
            scrollContainer.addEventListener('scroll', () => {
                scrollTopBtn.hidden = scrollContainer.scrollTop < 260;
            }, { passive: true });
            scrollTopBtn.addEventListener('click', () => {
                scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
            });
        }

        // Phase F: Reader Focus Mode, Quick Citation Copy, and Quick Font Stepper in Topbar Popover
        document.getElementById('readerFullscreenBtn')?.addEventListener('click', (e) => {
            const dlg = document.getElementById('documentViewer');
            if (!dlg) return;
            const expanded = dlg.classList.toggle('document-viewer--expanded');
            e.currentTarget.setAttribute('aria-pressed', String(expanded));
            e.currentTarget.textContent = expanded ? 'ออกจากโหมดโฟกัส' : 'โหมดโฟกัส';
        });

        document.getElementById('readerCopyCitationBtn')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            const title = currentReaderDocument?.name || document.getElementById('documentViewerTitle')?.textContent || 'เอกสาร';
            const url = safeExternalUrl(currentReaderDocument?.url || document.getElementById('documentViewerExternal')?.href || '');
            const text = url ? title + ' — ' + url : title;
            try {
                if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
                btn.textContent = 'คัดลอกแล้ว ✓';
                setTimeout(() => { btn.textContent = 'คัดลอกอ้างอิง'; }, 1800);
            } catch {
                btn.textContent = 'คัดลอกไม่สำเร็จ';
                setTimeout(() => { btn.textContent = 'คัดลอกอ้างอิง'; }, 1800);
            }
        });

        document.querySelectorAll('[data-quick-font]').forEach(btn => {
            btn.addEventListener('click', () => {
                const size = btn.dataset.quickFont;
                if (!FONT_SIZE_LEVELS.some(l => l.key === size)) return;
                saveSettings({ fontSize: size });
            });
        });
        document.querySelectorAll('[data-quick-font-step]').forEach(btn => {
            btn.addEventListener('click', () => {
                const step = Number(btn.dataset.quickFontStep || 0);
                const nextIdx = Math.max(0, Math.min(FONT_SIZE_LEVELS.length - 1, getFontLevelIndex(appSettings.fontSize) + step));
                saveSettings({ fontSize: FONT_SIZE_LEVELS[nextIdx].key });
            });
        });
        const quickFontSlider = document.getElementById('quickFontSlider');
        if (quickFontSlider) {
            quickFontSlider.addEventListener('input', () => {
                const nextIdx = Math.max(0, Math.min(FONT_SIZE_LEVELS.length - 1, Number(quickFontSlider.value)));
                saveSettings({ fontSize: FONT_SIZE_LEVELS[nextIdx].key });
            });
        }
        applyDisplaySettings();

        // Phase H: In-App Article Composer & Legal Q&A Board
        async function submitInAppArticle() {
            const statusEl = document.getElementById('inAppArticleStatus');
            const btn = document.getElementById('inAppArticleSubmitBtn');
            const user = auth?.currentUser;
            if (!user || !contentDb) { if (statusEl) statusEl.textContent = 'กรุณาเข้าสู่ระบบก่อนสร้างบทความ'; return; }
            const check = validateArticlePayload({
                kind: document.getElementById('inAppArticleKind')?.value,
                title: document.getElementById('inAppArticleTitle')?.value,
                summary: document.getElementById('inAppArticleSummary')?.value,
                body: document.getElementById('inAppArticleBody')?.value,
                relatedDocUrl: document.getElementById('inAppArticleRefUrl')?.value,
                tags: document.getElementById('inAppArticleTags')?.value,
            });
            if (!check.ok) { if (statusEl) statusEl.textContent = check.errors.join(' · '); return; }
            if (btn) btn.disabled = true;
            if (statusEl) statusEl.textContent = 'กำลังบันทึกบทความ...';
            try {
                const targetStatus = verifiedAdmin ? 'published' : 'draft';
                await addDoc(collection(contentDb, 'knowledgeArticles'), {
                    ...check.payload,
                    status: targetStatus,
                    version: 1,
                    updatedBy: user.uid,
                    updatedAt: serverTimestamp(),
                });
                document.getElementById('inAppArticleForm')?.reset();
                if (statusEl) statusEl.textContent = verifiedAdmin ? 'เผยแพร่บทความสำเร็จแล้ว' : 'ส่งฉบับร่างเรียบร้อย รอผู้ดูแลระบบตรวจอนุมัติ';
                if (verifiedAdmin) {
                    kmArticlesCache = null; kmArticlesState = 'idle'; articleCommentsCache.clear();
                    await loadPublishedKmArticles(authSessionGeneration);
                    renderKmArticlesView();
                }
            } catch (err) {
                if (statusEl) statusEl.textContent = 'บันทึกบทความไม่สำเร็จ: ' + (err?.code || 'โปรดตรวจสอบสิทธิ์');
            } finally {
                if (btn) btn.disabled = false;
            }
        }

        let legalQuestionsCache = null;
        let legalQuestionsState = 'idle';
        async function loadLegalQuestions(session) {
            if (!contentDb || !auth?.currentUser) { legalQuestionsState = 'error'; return []; }
            legalQuestionsState = 'loading';
            try {
                const snap = await getDocs(query(collection(contentDb, 'legalQuestions'), limit(60)));
                if (session !== authSessionGeneration) return [];
                legalQuestionsCache = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                legalQuestionsState = 'ready';
                return legalQuestionsCache;
            } catch {
                if (session === authSessionGeneration) legalQuestionsState = 'error';
                return [];
            }
        }

        async function submitLegalQuestion() {
            const statusEl = document.getElementById('qaFormStatus');
            const btn = document.getElementById('qaSubmitBtn');
            const user = auth?.currentUser;
            if (!user || !contentDb) { if (statusEl) statusEl.textContent = 'กรุณาเข้าสู่ระบบก่อนตั้งคำถาม'; return; }
            const check = validateQuestionPayload({
                title: document.getElementById('qaTitle')?.value,
                detail: document.getElementById('qaDetail')?.value,
                tags: document.getElementById('qaTags')?.value,
            });
            if (!check.ok) { if (statusEl) statusEl.textContent = check.errors.join(' · '); return; }
            if (btn) btn.disabled = true;
            if (statusEl) statusEl.textContent = 'กำลังส่งคำถาม...';
            try {
                await addDoc(collection(contentDb, 'legalQuestions'), {
                    ...check.payload,
                    askedBy: user.uid,
                    askedByName: String(user.displayName || user.email || 'ผู้ใช้งาน').slice(0, 120),
                    answeredBy: '',
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                });
                document.getElementById('qaAskForm')?.reset();
                if (statusEl) statusEl.textContent = 'ส่งคำถามเข้ากระดานเรียบร้อยแล้ว';
                await loadLegalQuestions(authSessionGeneration);
                renderLegalQaView();
            } catch (err) {
                if (statusEl) statusEl.textContent = 'ส่งคำถามไม่สำเร็จ: ' + (err?.code || 'โปรดลองอีกครั้ง');
            } finally {
                if (btn) btn.disabled = false;
            }
        }

        function renderLegalQaView() {
            const list = document.getElementById('qaList');
            const count = document.getElementById('qaCount');
            if (!list || !count) return;
            list.replaceChildren();
            if (legalQuestionsState === 'loading') { count.textContent = 'กำลังโหลดกระดานถาม-ตอบ...'; return; }
            if (legalQuestionsState === 'error') { count.textContent = 'ไม่สามารถโหลดกระดานถาม-ตอบได้ในขณะนี้'; return; }
            const queryText = document.getElementById('qaSearch')?.value || '';
            const statusFilter = document.getElementById('qaStatusFilter')?.value || 'all';
            const items = sortQuestionsWithPins(filterLegalQuestions(legalQuestionsCache || [], { status: statusFilter, query: queryText }));
            updateModerationBadges();
            count.textContent = 'พบ ' + items.length + ' กระทู้ถาม-ตอบ';
            if (!items.length) {
                const p = document.createElement('p');
                p.className = 'text-sm text-gray-600';
                p.textContent = 'ยังไม่มีคำถามที่ตรงกับเงื่อนไข';
                list.append(p);
                return;
            }
            const frag = document.createDocumentFragment();
            for (const q of items) {
                const card = document.createElement('article');
                card.className = 'km-qa-card';
                const badge = document.createElement('span');
                const st = q.status || 'open';
                badge.className = 'km-qa-status km-qa-status-' + st;
                badge.textContent = QA_STATUS_LABELS[st] || st;
                const title = document.createElement('h3');
                title.className = 'km-qa-title';
                title.textContent = String(q.title || '');
                const meta = document.createElement('small');
                meta.className = 'km-meta-inline';
                meta.textContent = 'โดย ' + String(q.askedByName || 'ผู้ใช้งาน');
                const detail = document.createElement('p');
                detail.className = 'km-qa-detail';
                detail.textContent = String(q.detail || '');
                if (q.pinned) {
                    const pinBadge = document.createElement('span');
                    pinBadge.className = 'km-pin-badge';
                    pinBadge.textContent = '📌 ปักหมุด';
                    card.append(pinBadge);
                }
                card.append(badge, title, meta, detail);

                const qaTools = document.createElement('div');
                qaTools.className = 'km-article-tools';
                const voteBtn = document.createElement('button');
                voteBtn.type = 'button';
                voteBtn.className = 'km-tool-btn km-vote-btn';
                voteBtn.textContent = '👍 มีประโยชน์ (' + (Number(q.helpfulCount) || 0) + ')';
                voteBtn.addEventListener('click', async () => {
                    const nextCount = (Number(q.helpfulCount) || 0) + 1;
                    q.helpfulCount = nextCount;
                    voteBtn.textContent = '👍 มีประโยชน์ (' + nextCount + ')';
                    showToast('บันทึกคะแนนมีประโยชน์แล้ว');
                });
                const qaShareBtn = document.createElement('button');
                qaShareBtn.type = 'button';
                qaShareBtn.className = 'km-tool-btn';
                qaShareBtn.textContent = '🔗 แชร์กระทู้';
                qaShareBtn.addEventListener('click', () => copyShareDeepLink('qa', q.id));
                qaTools.append(voteBtn, qaShareBtn);
                if (verifiedAdmin) {
                    const pinBtn = document.createElement('button');
                    pinBtn.type = 'button';
                    pinBtn.className = 'km-tool-btn';
                    pinBtn.textContent = q.pinned ? '📌 เลิกปักหมุด' : '📌 ปักหมุดกระทู้';
                    pinBtn.addEventListener('click', async () => {
                        try {
                            await updateDoc(doc(contentDb, 'legalQuestions', q.id), { pinned: !q.pinned, updatedAt: serverTimestamp() });
                            await loadLegalQuestions(authSessionGeneration);
                            renderLegalQaView();
                        } catch { showToast('ไม่สามารถเปลี่ยนสถานะปักหมุดได้'); }
                    });
                    qaTools.append(pinBtn);
                    if (q.answer) {
                        const faqBtn = document.createElement('button');
                        faqBtn.type = 'button';
                        faqBtn.className = 'km-tool-btn';
                        faqBtn.textContent = '✨ แปลงเป็นบทความ FAQ';
                        faqBtn.addEventListener('click', async () => {
                            const conv = buildFaqFromQuestion(q);
                            if (!conv.ok) { showToast(conv.error); return; }
                            try {
                                await addDoc(collection(contentDb, 'knowledgeArticles'), {
                                    ...conv.article,
                                    version: 1,
                                    updatedBy: auth.currentUser.uid,
                                    updatedAt: serverTimestamp(),
                                });
                                kmArticlesCache = null;
                                showToast('แปลงคำตอบเป็นบทความ FAQ เข้าคลังความรู้แล้ว');
                            } catch { showToast('ไม่สามารถแปลงเป็นบทความ FAQ ได้'); }
                        });
                        qaTools.append(faqBtn);
                    }
                }
                card.append(qaTools);

                if (q.answer) {
                    const ansBox = document.createElement('div');
                    ansBox.className = 'km-qa-answer';
                    const ansLabel = document.createElement('strong');
                    ansLabel.textContent = 'คำตอบจากผู้ดูแลระบบ' + (q.answeredBy ? ' (' + q.answeredBy + ')' : '') + ': ';
                    const ansText = document.createElement('span');
                    ansText.textContent = String(q.answer);
                    ansBox.append(ansLabel, ansText);
                    const refUrl = safeExternalUrl(q.answerDocUrl);
                    if (refUrl) {
                        const refBtn = document.createElement('button');
                        refBtn.type = 'button';
                        refBtn.className = 'km-article-ref-btn';
                        refBtn.textContent = 'เปิดเอกสารอ้างอิง';
                        refBtn.addEventListener('click', () => openDocumentViewer(q.title || 'เอกสารอ้างอิง', refUrl));
                        ansBox.append(refBtn);
                    }
                    card.append(ansBox);
                }

                if (verifiedAdmin) {
                    const replyWrap = document.createElement('details');
                    replyWrap.className = 'km-qa-reply-form';
                    const sum = document.createElement('summary');
                    sum.textContent = q.answer ? 'แก้ไขคำตอบ (Admin)' : 'ตอบคำถามนี้ (Admin)';
                    const ta = document.createElement('textarea');
                    ta.rows = 3; ta.maxLength = 6000; ta.placeholder = 'พิมพ์คำตอบข้อกฎหมาย...'; ta.value = q.answer || '';
                    const urlIn = document.createElement('input');
                    urlIn.type = 'url'; urlIn.maxLength = 1500; urlIn.placeholder = 'ลิงก์เอกสารอ้างอิง HTTPS (ไม่บังคับ)'; urlIn.value = q.answerDocUrl || '';
                    const saveBtn = document.createElement('button');
                    saveBtn.type = 'button'; saveBtn.textContent = 'บันทึกคำตอบ';
                    const stMsg = document.createElement('span');
                    saveBtn.addEventListener('click', async () => {
                        const res = validateAnswerPayload({ answer: ta.value, answerDocUrl: urlIn.value, status: 'answered' });
                        if (!res.ok) { stMsg.textContent = res.errors.join(' · '); return; }
                        saveBtn.disabled = true; stMsg.textContent = 'กำลังบันทึก...';
                        try {
                            await updateDoc(doc(contentDb, 'legalQuestions', q.id), {
                                ...res.payload,
                                answeredBy: String(auth.currentUser?.displayName || auth.currentUser?.email || 'Admin').slice(0, 120),
                                updatedAt: serverTimestamp(),
                            });
                            await loadLegalQuestions(authSessionGeneration);
                            renderLegalQaView();
                        } catch (err) {
                            stMsg.textContent = 'บันทึกไม่สำเร็จ: ' + (err?.code || 'unknown');
                            saveBtn.disabled = false;
                        }
                    });
                    replyWrap.append(sum, ta, urlIn, saveBtn, stMsg);
                    card.append(replyWrap);
                }
                frag.append(card);
            }
            list.append(frag);
        }
