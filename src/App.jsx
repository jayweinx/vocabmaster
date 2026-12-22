import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { BookOpen, Brain, List, Plus, ChevronRight, ChevronLeft, RotateCw, Check, X, Trash2, Edit2, Save, Languages, Award, Keyboard, Volume2, CheckCircle, History, AlertCircle, Clock, EyeOff, AlertTriangle, Square, CheckSquare, Zap, Delete, Folder, Download, Upload, Info, Search, Cloud, CloudOff, LogIn, LogOut, Copy, UserRound } from 'lucide-react';
import TeacherLogin from './components/TeacherLogin';
import PlayerOnboarding from './components/PlayerOnboarding';
import FormSelection from './components/FormSelection';
import StudentManagement from './components/StudentManagement';
import { LearningXpToast, SessionXpLine } from './components/LearningXpBadge';
import SentenceBuilderQuestion from './components/SentenceBuilderQuestion';
import VocabMazeMode from './games/VocabMazeMode';
import VocabQuestRPG from './games/VocabQuestRPG';
import { sampleRandomWords } from './games/rpg/rpgHelpers';
import { assignQuizQuestionTypes, SENTENCE_BUILDER } from './quiz/sentenceBuilderHelpers';
import { isSupabaseConfigured } from './lib/supabase';
import { analyseDocxFile } from './services/docxImportService';
import { getCurrentSession, isAllowlistedTeacher, loadCloudLibrary, onAuthChange, signOutTeacher, syncCloudLibrary, validateLibrary } from './services/vocabularyService';
import { checkPlayerIdentityAvailability, createAnonymousPlayer, loadPlayerProfile, touchPlayerLastSeen } from './services/playerService';
import { requestPlayerForm } from './services/formAssignmentService';
import { isAnonymousPlayerSession, playerSessionRoute } from './services/playerIdentity';
import { flushPendingLearningAttempts, getMyXpSummary } from './services/learningXpService';
import useLearningXp from './hooks/useLearningXp';
import { challengeMatchesWord, optionCorrectForWord, quizServerType } from './services/verifiedChallengeHelpers';

// Temporarily hide Vocab Maze until its gameplay is redesigned.
// Flip this flag to true to restore the existing game and its data.
const ENABLE_VOCAB_MAZE = false;

const normalizeAnswer = (text) => String(text || '')
          .trim()
          .toLowerCase()
          .replace(/…/g, '...')
          .replace(/\s+/g, '');



        function CelebrationUI({ show }) {
          const version = useMemo(() => Math.floor(Math.random() * 5), []);
          if (!show) return null;

          const palette = ['#f59e0b', '#10b981', '#6366f1', '#ec4899', '#06b6d4', '#ef4444'];
          const confetti = Array.from({ length: 42 }, (_, i) => ({
            left: `${(i * 17) % 100}%`,
            delay: `${(i % 12) * 0.12}s`,
            duration: `${2.4 + (i % 5) * 0.35}s`,
            color: palette[i % palette.length]
          }));
          const fireworks = [
            { left: '18%', top: '24%', color: '#f59e0b', delay: '0s' },
            { left: '78%', top: '22%', color: '#ec4899', delay: '0.35s' },
            { left: '50%', top: '13%', color: '#06b6d4', delay: '0.7s' },
            { left: '32%', top: '42%', color: '#10b981', delay: '1.05s' },
            { left: '68%', top: '43%', color: '#6366f1', delay: '1.4s' }
          ];
          const stars = ['⭐','✨','🌟','💫','⭐','✨','🌟','💫'];
          const balloons = ['🎈','🎈','🎉','🎈','🎊','🎈','🎉'];

          return (
            <div className="celebration-stage" aria-hidden="true">
              {version === 0 && fireworks.map((f, i) => (
                <span key={i} className="firework" style={{ left: f.left, top: f.top, color: f.color, animationDelay: f.delay }} />
              ))}
              {version === 1 && confetti.map((c, i) => (
                <span key={i} className="confetti-piece" style={{ left: c.left, background: c.color, animationDelay: c.delay, animationDuration: c.duration }} />
              ))}
              {version === 2 && (
                <>
                  <div className="sparkle-ring" />
                  {stars.map((s, i) => (
                    <span key={i} className="star-pop" style={{ left: `${12 + (i * 11)}%`, top: `${18 + (i % 3) * 16}%`, animationDelay: `${i * 0.16}s` }}>{s}</span>
                  ))}
                </>
              )}
              {version === 3 && balloons.map((b, i) => (
                <span key={i} className="balloon" style={{ left: `${8 + i * 14}%`, animationDelay: `${i * 0.28}s` }}>{b}</span>
              ))}
              {version === 4 && (
                <>
                  {confetti.slice(0, 22).map((c, i) => (
                    <span key={`c-${i}`} className="confetti-piece" style={{ left: c.left, background: c.color, animationDelay: c.delay, animationDuration: c.duration }} />
                  ))}
                  {fireworks.slice(0, 3).map((f, i) => (
                    <span key={`f-${i}`} className="firework" style={{ left: f.left, top: f.top, color: f.color, animationDelay: f.delay }} />
                  ))}
                </>
              )}
            </div>
          );
        }

        const shuffleArray = (array) => {
          const newArr = [...array];
          for (let i = newArr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
          }
          return newArr;
        };

        const playAudio = async (text, lang, rate = 1.0) => {
          if (!window.speechSynthesis || !text) return;
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = lang;
          utterance.rate = rate;
          window.speechSynthesis.speak(utterance);
        };

        const playSoundEffect = (type) => {
          const AudioContext = window.AudioContext || window.webkitAudioContext;
          if (!AudioContext) return;
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          const now = ctx.currentTime;

          if (type === 'correct') {
            osc.type = 'sine'; osc.frequency.setValueAtTime(523.25, now); osc.frequency.exponentialRampToValueAtTime(1046.50, now + 0.1); gain.gain.setValueAtTime(0.1, now); gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3); osc.start(now); osc.stop(now + 0.3);
          } else if (type === 'wrong') {
            osc.type = 'sawtooth'; osc.frequency.setValueAtTime(200, now); osc.frequency.linearRampToValueAtTime(100, now + 0.3); gain.gain.setValueAtTime(0.1, now); gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3); osc.start(now); osc.stop(now + 0.3);
          }
        };

        const formatTime = (seconds) => {
          const mins = Math.floor(seconds / 60);
          const secs = seconds % 60;
          return `${mins}:${secs.toString().padStart(2, '0')}`;
        };

        const hasChineseText = (text) => /[\u3400-\u9fff]/.test(String(text || ''));
        const cleanCellText = (text) => String(text || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
        const getMeaningParts = (item) => [cleanCellText(item?.meaning), cleanCellText(item?.mandarin)].filter(Boolean);
        const formatWordWithMeanings = (item) => [cleanCellText(item?.word), ...getMeaningParts(item)].filter(Boolean).join(' — ');
        const normalizeWordKey = (text) => cleanCellText(text).toLowerCase();
        const normalizeCategoryKey = (text) => cleanCellText(text || 'General').toLowerCase();
        const makeImportKey = (word, category) => `${normalizeCategoryKey(category)}::${normalizeWordKey(word)}`;
        const makeId = (prefix = 'id') => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const normalizeDash = (text) => cleanCellText(text).replace(/[‐‑‒–—―]/g, '-').replace(/\s*-\s*/g, ' - ');

        const stripLinePrefix = (line) => cleanCellText(line)
            .replace(/^[•●▪▫◦*]\s*/, '')
            .replace(/^\(?\d+[\s\.)、:-]+/, '')
            .replace(/^[a-zA-Z][\s\.)、:-]+(?=\S)/, '')
            .replace(/^[\-–—]\s+/, '')
            .trim();

        const inferHeadingType = (line, lineIndex = 0, hasDocumentTitle = false) => {
            const original = cleanCellText(line);
            const text = normalizeDash(original).replace(/[:：]+$/, '');
            const lower = text.toLowerCase();
            if (!text) return null;
            if (/^page\s+\d+/i.test(text)) {
                const pageMatch = text.match(/^page\s+(\d+)/i);
                const contexts = [];
                const paperMatch = text.match(/\bpaper\s+\d+\b/i);
                const partMatch = text.match(/\bpart\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
                const writingMatch = text.match(/\bwriting\b/i);
                const passageMatch = text.match(/\bpassage\s*[:：]\s*.+$/i);
                if (paperMatch) contexts.push({ kind: 'PAPER', label: normalizeDash(paperMatch[0]), rawHeading: original, level: 1 });
                if (partMatch) contexts.push({ kind: 'SECTION', label: normalizeDash(partMatch[0]), rawHeading: original, level: 2 });
                if (!partMatch && writingMatch) contexts.push({ kind: 'SECTION', label: 'Writing', rawHeading: original, level: 2 });
                if (passageMatch) contexts.push({ kind: 'PASSAGE', label: normalizeDash(passageMatch[0]).replace(/^passage\s*[:：]\s*/i, 'Passage - '), rawHeading: original, level: 3 });
                return { kind: 'PAGE_CONTEXT', label: text, rawHeading: original, sourcePage: pageMatch ? Number(pageMatch[1]) : null, contexts };
            }
            if (/^paper\s+\d+\b/i.test(text)) return { kind: 'PAPER', label: text, rawHeading: original, level: 1 };
            if (/^part\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(text)) {
                const instructionMatch = text.match(/^part\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+-\s+instructions?$/i);
                if (instructionMatch) return { kind: 'INSTRUCTIONS', label: 'Instructions', rawHeading: original, level: 3 };
                return { kind: 'SECTION', label: text, rawHeading: original, level: 2 };
            }
            if (/^(section|unit|chapter)\s+[A-Za-z0-9]+\b/i.test(text)) return { kind: 'SECTION', label: text, rawHeading: original, level: 2 };
            if (/^writing\b/i.test(text)) return { kind: 'SECTION', label: text, rawHeading: original, level: 2 };
            if (/^instructions?\b/i.test(text)) return { kind: 'INSTRUCTIONS', label: text.replace(/^part\s+\S+\s+-\s+/i, ''), rawHeading: original, level: 3 };
            if (/^question\s+\d+\b/i.test(text)) return { kind: 'QUESTION', label: text, rawHeading: original, level: 3 };
            if (/^questions\s+\d+\s*-\s*\d+\b/i.test(text)) return { kind: 'QUESTION_RANGE', label: text, rawHeading: original, level: 3 };
            if (/^passage\s+vocabulary\b/i.test(text)) {
                const paragraphMatch = text.match(/paragraphs?\s+.+$/i);
                return { kind: 'PASSAGE_SUBSECTION', label: paragraphMatch ? normalizeDash(paragraphMatch[0]) : text, rawHeading: original, level: 4 };
            }
            if (/^passage\b/i.test(text)) return { kind: 'PASSAGE', label: text, rawHeading: original, level: 3 };
            if (/^text\s+[A-Z]\b/i.test(text)) return { kind: 'TEXT', label: text, rawHeading: original, level: 3 };
            if (/^options?\s+[A-Z](?:\s*-\s*[A-Z])?\b/i.test(text)) return { kind: 'OPTIONS', label: text, rawHeading: original, level: 3 };
            if (/vocabulary$/i.test(text) && hasDocumentTitle && !/[()[\]\u3400-\u9fff]/.test(text)) return { kind: 'SUBTITLE', label: text, rawHeading: original, level: 0 };
            if (lineIndex <= 3 && !hasDocumentTitle && !/[()[\]\u3400-\u9fff]/.test(text) && text.split(/\s+/).length >= 3) {
                return { kind: 'DOCUMENT_TITLE', label: text, rawHeading: original, level: 0 };
            }
            if (!/[()[\]\u3400-\u9fff]/.test(text) && text.split(/\s+/).length >= 2 && text.split(/\s+/).length <= 5) {
                return { kind: 'UNKNOWN', label: text, rawHeading: original, level: 3, needsReview: true };
            }
            return null;
        };

        const detectHeading = (line) => {
            const heading = inferHeadingType(line);
            if (!heading || heading.kind === 'SUBTITLE') return null;
            if (heading.kind === 'DOCUMENT_TITLE') return { type: 'section', value: heading.label };
            if (heading.kind === 'PAPER') return { type: 'section', value: heading.label };
            if (heading.kind === 'SECTION') return { type: 'part', value: heading.label };
            if (['QUESTION', 'QUESTION_RANGE', 'PASSAGE', 'PASSAGE_SUBSECTION', 'TEXT', 'OPTIONS', 'INSTRUCTIONS', 'UNKNOWN'].includes(heading.kind)) return { type: 'question', value: heading.label };
            return null;
        };

        const splitChineseTail = (text) => {
            const match = String(text || '').match(/^(.*?)([\u3400-\u9fff][\u3400-\u9fff0-9A-Za-z\s；;，,、。.\-–—()（）\/]*)$/);
            if (!match) return { before: cleanCellText(text), mandarin: '' };
            return { before: cleanCellText(match[1]), mandarin: cleanCellText(match[2]) };
        };

        const buildPreviewItem = (draft, lineNumber, rawSource, context, fallbackCategory) => {
            const item = {
                id: `preview-${lineNumber}-${Math.random().toString(36).slice(2)}`,
                lineNumber,
                rawSource,
                word: cleanCellText(draft.word),
                pronunciation: cleanCellText(draft.pronunciation).replace(/^\/|\/$/g, ''),
                meaning: cleanCellText(draft.meaning),
                mandarin: cleanCellText(draft.mandarin),
                category: cleanCellText(draft.category || context.unit || fallbackCategory || 'General'),
                section: cleanCellText(context.section),
                part: cleanCellText(context.part),
                question: cleanCellText(context.question),
                ignored: false
            };
            return item;
        };

        const parseVocabularyLine = (line, lineNumber, context, fallbackCategory) => {
            const rawSource = line;
            let text = stripLinePrefix(line);
            if (!text) return null;
            if (detectHeading(text)) return null;

            let pronunciation = '';
            const pronMatch = text.match(/\/([^/]+)\//);
            if (pronMatch) {
                pronunciation = pronMatch[1];
                text = cleanCellText(text.replace(pronMatch[0], ' '));
            }

            let meaning = '';
            const meaningMatch = text.match(/\[([^\]]+)\]/);
            if (meaningMatch) {
                meaning = meaningMatch[1];
                text = cleanCellText(text.replace(meaningMatch[0], ' '));
            }

            if (text.includes('|')) {
                const parts = text.split('|').map(cleanCellText).filter(Boolean);
                if (parts.length >= 2) {
                    const chinesePart = parts.find(hasChineseText) || '';
                    const word = parts[0];
                    const nonChinese = parts.slice(1).filter(p => p !== chinesePart);
                    return buildPreviewItem({
                        word,
                        pronunciation,
                        meaning: meaning || nonChinese.join(' '),
                        mandarin: chinesePart || (hasChineseText(parts[parts.length - 1]) ? parts[parts.length - 1] : '')
                    }, lineNumber, rawSource, context, fallbackCategory);
                }
            }

            if (/\t/.test(rawSource) || /\s{2,}/.test(rawSource)) {
                const parts = rawSource.split(/\t+|\s{2,}/).map(part => stripLinePrefix(part)).filter(Boolean);
                if (parts.length >= 2) {
                    const word = parts[0];
                    const chinesePart = parts.find((part, index) => index > 0 && hasChineseText(part)) || '';
                    const meaningParts = parts.slice(1).filter(part => part !== chinesePart && !/^\/[^/]+\/$/.test(part));
                    return buildPreviewItem({
                        word,
                        pronunciation,
                        meaning: meaning || meaningParts.join(' '),
                        mandarin: chinesePart
                    }, lineNumber, rawSource, context, fallbackCategory);
                }
            }

            const dashMatch = text.match(/^(.+?)\s+[-–—]\s+(.+)$/);
            if (dashMatch && hasChineseText(dashMatch[2])) {
                return buildPreviewItem({
                    word: dashMatch[1],
                    pronunciation,
                    meaning,
                    mandarin: dashMatch[2]
                }, lineNumber, rawSource, context, fallbackCategory);
            }

            const { before, mandarin } = splitChineseTail(text);
            if (before && mandarin) {
                return buildPreviewItem({
                    word: before,
                    pronunciation,
                    meaning,
                    mandarin
                }, lineNumber, rawSource, context, fallbackCategory);
            }

            if (/^[A-Za-z][A-Za-z0-9\s'\-]+$/.test(text) && text.split(/\s+/).length <= 4) {
                return buildPreviewItem({
                    word: text,
                    pronunciation,
                    meaning,
                    mandarin: ''
                }, lineNumber, rawSource, context, fallbackCategory);
            }

            return null;
        };

        const evaluateImportStatus = (item, existingWords = [], duplicateAction = 'skip') => {
            if (item.ignored) return { status: 'Ignored', tone: 'gray', message: 'Ignored' };
            if (!cleanCellText(item.word)) return { status: 'Error', tone: 'red', message: 'Missing word' };
            const duplicate = existingWords.find(word => makeImportKey(word.word, word.category) === makeImportKey(item.word, item.category));
            if (duplicate) return { status: 'Duplicate', tone: 'amber', message: duplicateAction === 'skip' ? 'Will skip existing' : duplicateAction === 'update' ? 'Will update existing' : 'Will keep both' };
            const warnings = [...(item.validationWarnings || [])];
            if (existingWords.some(word => normalizeWordKey(word.word) === normalizeWordKey(item.word))) warnings.push('Existing elsewhere');
            if (!cleanCellText(item.meaning)) warnings.push('Missing meaning');
            if (!cleanCellText(item.mandarin)) warnings.push('Missing Mandarin');
            if (cleanCellText(item.word).length > 600 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(item.word)) warnings.push('Check malformed word');
            const uniqueWarnings = [...new Set(warnings)];
            if (uniqueWarnings.length) return { status: 'Warning', tone: 'yellow', message: uniqueWarnings.join(', ') };
            return { status: 'Ready', tone: 'emerald', message: 'Ready' };
        };

        const parseVocabularyInput = (inputText, category = 'General') => {
            const rawLines = String(inputText || '').split(/\r?\n/);
            const context = { section: '', unit: '', part: '', question: '' };
            const items = [];
            const headings = [];
            const unrecognised = [];

            rawLines.forEach((rawLine, index) => {
                const lineNumber = index + 1;
                const cleaned = cleanCellText(rawLine);
                if (!cleaned) return;
                const heading = detectHeading(cleaned);
                if (heading) {
                    context[heading.type] = heading.value;
                    if (heading.type === 'unit') context.question = '';
                    if (heading.type === 'part') context.question = '';
                    headings.push({ lineNumber, text: cleaned, ...heading });
                    return;
                }
                const item = parseVocabularyLine(rawLine, lineNumber, context, category);
                if (item) {
                    items.push(item);
                } else {
                    unrecognised.push({ id: `unrecognised-${lineNumber}`, lineNumber, text: rawLine });
                }
            });

            return {
                items,
                headings,
                unrecognised,
                totalLines: rawLines.filter(line => cleanCellText(line)).length
            };
        };

        const getFolderPathNames = (folderId, folders = []) => {
            const byId = new Map(folders.map(folder => [folder.id, folder]));
            const path = [];
            let current = byId.get(folderId);
            const seen = new Set();
            while (current && !seen.has(current.id)) {
                seen.add(current.id);
                path.unshift(current.name);
                current = current.parentId ? byId.get(current.parentId) : null;
            }
            return path;
        };

        const getFolderPath = (folderId, folders = []) => getFolderPathNames(folderId, folders).join(' › ');
        const getRelativeFolderPath = (folderId, currentFolderId, folders = []) => {
            const fullPath = getFolderPathNames(folderId, folders);
            if (!currentFolderId) return fullPath.join(' › ');
            const currentPath = getFolderPathNames(currentFolderId, folders);
            const isWithinCurrent = currentPath.every((name, index) => fullPath[index] === name);
            if (!isWithinCurrent) return fullPath.join(' › ');
            return fullPath.slice(currentPath.length).join(' › ');
        };
        const makeFolderPathKey = (names = []) => names.map(normalizeCategoryKey).join('>');

        const buildLegacyFolders = (words = [], existingFolders = []) => {
            const nextFolders = Array.isArray(existingFolders) ? [...existingFolders] : [];
            const folderByPath = new Map();
            const ensurePath = (pathNames, type = 'LEGACY') => {
                let parentId = null;
                let folder = null;
                const cleanNames = pathNames.map(cleanCellText).filter(Boolean);
                cleanNames.forEach((name, index) => {
                    const pathKey = makeFolderPathKey(cleanNames.slice(0, index + 1));
                    folder = folderByPath.get(pathKey) || nextFolders.find(item => item.parentId === parentId && normalizeCategoryKey(item.name) === normalizeCategoryKey(name));
                    if (!folder) {
                        folder = { id: makeId('folder'), name, parentId, type: index === cleanNames.length - 1 ? type : 'LEGACY_PARENT', createdAt: new Date().toISOString() };
                        nextFolders.push(folder);
                    }
                    folderByPath.set(pathKey, folder);
                    parentId = folder.id;
                });
                return folder;
            };

            nextFolders.forEach(folder => {
                const path = getFolderPathNames(folder.id, nextFolders);
                if (path.length) folderByPath.set(makeFolderPathKey(path), folder);
            });

            const nextWords = words.map(word => {
                if (word.folderId && nextFolders.some(folder => folder.id === word.folderId)) return word;
                const category = cleanCellText(word.category || 'General');
                const folder = ensurePath(category.split('›').map(cleanCellText).filter(Boolean), 'LEGACY');
                return { ...word, folderId: folder?.id, category };
            });

            return { folders: nextFolders, words: nextWords };
        };

        const createStructuredParser = (existingFolders = []) => {
            const proposedFolders = [];
            const proposedByPath = new Map();
            const existingByPath = new Map();
            existingFolders.forEach(folder => {
                const path = getFolderPathNames(folder.id, existingFolders);
                if (path.length) existingByPath.set(makeFolderPathKey(path), folder);
            });

            const ensureFolder = (pathNames, draft = {}) => {
                const cleanNames = pathNames.map(cleanCellText).filter(Boolean);
                if (!cleanNames.length) return null;
                const pathKey = makeFolderPathKey(cleanNames);
                let folder = proposedByPath.get(pathKey);
                if (folder) {
                    folder.sourcePage = folder.sourcePage || draft.sourcePage || null;
                    folder.rawHeading = folder.rawHeading || draft.rawHeading || '';
                    return folder;
                }
                const parent = cleanNames.length > 1 ? ensureFolder(cleanNames.slice(0, -1), { type: 'AUTO_PARENT' }) : null;
                const existing = existingByPath.get(pathKey);
                folder = {
                    id: makeId('proposed-folder'),
                    name: cleanNames[cleanNames.length - 1],
                    parentId: parent?.id || null,
                    type: draft.type || 'SECTION',
                    rawHeading: draft.rawHeading || '',
                    sourcePage: draft.sourcePage || null,
                    lineNumber: draft.lineNumber || null,
                    needsReview: Boolean(draft.needsReview),
                    existingFolderId: existing?.id || null,
                    ignored: false
                };
                proposedFolders.push(folder);
                proposedByPath.set(pathKey, folder);
                return folder;
            };

            return { proposedFolders, ensureFolder };
        };

        const parseStructuredVocabularyInput = (inputText, fallbackCategory = 'General', existingFolders = []) => {
            const rawLines = String(inputText || '').split(/\r?\n/);
            const parser = createStructuredParser(existingFolders);
            const context = { document: '', paper: '', section: '', content: '', passage: '', sourcePage: null };
            const headings = [];
            const unknownHeadings = [];
            const unrecognised = [];
            const items = [];
            let documentLocked = false;

            const currentPath = () => [
                context.document || fallbackCategory || 'General',
                context.paper,
                context.section,
                context.passage && context.content !== context.passage ? context.passage : '',
                context.content
            ].filter(Boolean);

            const applyHeading = (heading, lineNumber) => {
                headings.push({ lineNumber, text: heading.rawHeading || heading.label, ...heading });
                if (heading.kind === 'PAGE_CONTEXT') {
                    context.sourcePage = heading.sourcePage || context.sourcePage;
                    heading.contexts.forEach(part => applyHeading({ ...part, sourcePage: context.sourcePage, fromPageContext: true }, lineNumber));
                    return;
                }
                if (heading.kind === 'SUBTITLE') return;
                if (heading.kind === 'DOCUMENT_TITLE') {
                    context.document = heading.label;
                    documentLocked = true;
                    context.paper = '';
                    context.section = '';
                    context.content = '';
                    context.passage = '';
                    parser.ensureFolder([context.document], { type: 'DOCUMENT_TITLE', rawHeading: heading.rawHeading, lineNumber, sourcePage: context.sourcePage });
                    return;
                }
                if (!context.document) {
                    context.document = cleanCellText(fallbackCategory || 'General');
                    parser.ensureFolder([context.document], { type: 'DOCUMENT_TITLE', rawHeading: context.document, lineNumber, sourcePage: context.sourcePage });
                }
                if (heading.kind === 'PAPER') {
                    context.paper = heading.label;
                    context.section = '';
                    context.content = '';
                    context.passage = '';
                    parser.ensureFolder([context.document, context.paper], { type: 'PAPER', rawHeading: heading.rawHeading, lineNumber, sourcePage: context.sourcePage });
                    return;
                }
                if (heading.kind === 'SECTION') {
                    context.section = heading.label;
                    context.content = '';
                    context.passage = '';
                    parser.ensureFolder([context.document, context.paper, context.section].filter(Boolean), { type: 'SECTION', rawHeading: heading.rawHeading, lineNumber, sourcePage: context.sourcePage });
                    return;
                }
                if (heading.kind === 'PASSAGE') {
                    context.content = heading.label;
                    context.passage = heading.label;
                    parser.ensureFolder(currentPath(), { type: 'PASSAGE', rawHeading: heading.rawHeading, lineNumber, sourcePage: context.sourcePage });
                    return;
                }
                if (heading.kind === 'PASSAGE_SUBSECTION' && context.passage) {
                    const passagePath = [context.document, context.paper, context.section, context.passage].filter(Boolean);
                    context.content = heading.label;
                    parser.ensureFolder([...passagePath, heading.label], { type: 'PASSAGE_SUBSECTION', rawHeading: heading.rawHeading, lineNumber, sourcePage: context.sourcePage });
                    return;
                }
                if (heading.kind === 'INSTRUCTIONS') {
                    context.content = heading.label || 'Instructions';
                    parser.ensureFolder(currentPath(), { type: 'INSTRUCTIONS', rawHeading: heading.rawHeading, lineNumber, sourcePage: context.sourcePage });
                    return;
                }
                if (['QUESTION', 'QUESTION_RANGE', 'TEXT', 'OPTIONS', 'UNKNOWN'].includes(heading.kind)) {
                    context.passage = '';
                    context.content = heading.label;
                    const folder = parser.ensureFolder(currentPath(), { type: heading.kind, rawHeading: heading.rawHeading, lineNumber, sourcePage: context.sourcePage, needsReview: heading.needsReview });
                    if (heading.kind === 'UNKNOWN') unknownHeadings.push({ ...heading, folderId: folder?.id, lineNumber });
                }
            };

            rawLines.forEach((rawLine, index) => {
                const lineNumber = index + 1;
                const cleaned = cleanCellText(rawLine);
                if (!cleaned) return;
                const nextMeaningful = rawLines.slice(index + 1).map(cleanCellText).find(Boolean) || '';
                const nextLooksVocabulary = Boolean(parseVocabularyLine(nextMeaningful, lineNumber + 1, { section: '', unit: fallbackCategory, part: '', question: '' }, fallbackCategory));
                let heading = inferHeadingType(cleaned, index, documentLocked);
                if (heading?.kind === 'DOCUMENT_TITLE' && nextLooksVocabulary) {
                    heading = { kind: 'UNKNOWN', label: normalizeDash(cleaned), rawHeading: cleaned, level: 3, needsReview: true };
                }
                if (heading) {
                    applyHeading(heading, lineNumber);
                    return;
                }
                if (!context.document) {
                    const maybeTitle = inferHeadingType(cleaned, index, false);
                    if (maybeTitle?.kind === 'DOCUMENT_TITLE') {
                        applyHeading(maybeTitle, lineNumber);
                        return;
                    }
                    context.document = cleanCellText(fallbackCategory || 'General');
                    parser.ensureFolder([context.document], { type: 'DOCUMENT_TITLE', rawHeading: context.document, lineNumber, sourcePage: context.sourcePage });
                }
                const folder = parser.ensureFolder(currentPath(), { type: 'VOCABULARY_CONTAINER', sourcePage: context.sourcePage });
                const item = parseVocabularyLine(rawLine, lineNumber, {
                    section: context.paper,
                    unit: context.document,
                    part: context.section,
                    question: context.content
                }, getFolderPath(folder?.id, parser.proposedFolders) || fallbackCategory);
                if (item) {
                    item.folderId = folder?.id;
                    item.category = getFolderPath(folder?.id, parser.proposedFolders) || item.category;
                    item.sourcePage = context.sourcePage || null;
                    item.rawHeading = folder?.rawHeading || '';
                    items.push(item);
                } else {
                    unrecognised.push({ id: `unrecognised-${lineNumber}`, lineNumber, text: rawLine, location: getFolderPath(folder?.id, parser.proposedFolders) });
                }
            });

            return {
                items,
                folders: parser.proposedFolders,
                headings,
                unknownHeadings,
                unrecognised,
                documentTitle: context.document || fallbackCategory || 'General',
                totalLines: rawLines.filter(line => cleanCellText(line)).length
            };
        };

        const flattenFolderOptions = (folders = []) => folders.map(folder => ({
            id: folder.id,
            label: getFolderPath(folder.id, folders) || folder.name,
            depth: Math.max(0, getFolderPathNames(folder.id, folders).length - 1)
        })).sort((a, b) => a.label.localeCompare(b.label));

        const getDescendantFolderIds = (folderId, folders = []) => {
            const ids = [];
            const walk = (parentId) => {
                folders.filter(folder => folder.parentId === parentId).forEach(folder => {
                    ids.push(folder.id);
                    walk(folder.id);
                });
            };
            walk(folderId);
            return ids;
        };

        const getFolderAndDescendantIds = (folderId, folders = []) => [folderId, ...getDescendantFolderIds(folderId, folders)];

        const getSelectedWordsForFolders = (words = [], folders = [], selectedFolderIds = new Set()) => {
            const allowedFolderIds = new Set();
            selectedFolderIds.forEach(folderId => {
                getFolderAndDescendantIds(folderId, folders).forEach(id => allowedFolderIds.add(id));
            });
            return words.filter(word => word.folderId ? allowedFolderIds.has(word.folderId) : selectedFolderIds.has(word.category || 'General'));
        };

        const ADVENTURE_CHUNK_SIZE = 18;
        const ADVENTURE_MIN_RETRY_SPACING = 3;

        const stableTextHash = (text = '') => {
            let hash = 0;
            String(text).split('').forEach(char => {
                hash = ((hash << 5) - hash) + char.charCodeAt(0);
                hash |= 0;
            });
            return Math.abs(hash);
        };

        const getAdventureWordsForFolder = (folderId, words = [], folders = []) => {
            const ids = new Set(getFolderAndDescendantIds(folderId, folders));
            return words
                .filter(word => word.folderId && ids.has(word.folderId) && word.word && word.mandarin)
                .sort((a, b) => {
                    const aKey = `${a.folderId || ''}|${a.word || ''}|${a.id || ''}`;
                    const bKey = `${b.folderId || ''}|${b.word || ''}|${b.id || ''}`;
                    return aKey.localeCompare(bKey);
                });
        };

        const buildAdventureSessions = (folderId, words = [], folders = []) => {
            const pool = getAdventureWordsForFolder(folderId, words, folders);
            if (!pool.length) return [];
            const chunks = [];
            for (let start = 0; start < pool.length; start += ADVENTURE_CHUNK_SIZE) {
                chunks.push(pool.slice(start, start + ADVENTURE_CHUNK_SIZE));
            }
            return chunks.map((chunk, index) => ({
                id: `${folderId}-adv-${index + 1}`,
                folderId,
                chunkIndex: index,
                title: chunks.length === 1 ? (chunk.length <= 5 ? 'Bonus Area' : 'Adventure 1') : `Adventure ${index + 1}`,
                words: chunk
            }));
        };

        const getAdventureStageKey = (folderId, chunkIndex = 0) => `adv:${folderId}:${chunkIndex}`;

        const getMasteryLevel = (progress) => {
            if (!progress || !progress.seenCount) return 'NEW';
            const accuracy = progress.correctCount / Math.max(1, progress.seenCount);
            if (progress.wrongCount >= 3 && accuracy < 0.65) return 'LEARNING';
            if (progress.correctCount >= 5 && accuracy >= 0.9) return 'NEAR_MASTERY';
            if (progress.correctCount >= 2 && accuracy >= 0.7) return 'FAMILIAR';
            return 'LEARNING';
        };

        const getBilingualMeaningParts = (word) => ({
            mandarin: cleanCellText(word?.mandarin),
            meaning: cleanCellText(word?.meaning)
        });

        const getBilingualMeaningLabel = (word) => {
            const parts = getBilingualMeaningParts(word);
            return [parts.mandarin, parts.meaning].filter(Boolean).join('\n');
        };

        const chooseUniqueDistractors = (target, words = [], field = 'mandarin', count = 3) => {
            const targetLabel = cleanCellText(target?.[field]);
            const nearby = words.filter(word => word.id !== target?.id && word.folderId === target?.folderId);
            const broader = words.filter(word => word.id !== target?.id && word.folderId !== target?.folderId);
            const seen = new Set([targetLabel]);
            const options = [];
            [...shuffleArray(nearby), ...shuffleArray(broader)].forEach(word => {
                const label = cleanCellText(word?.[field]);
                if (!label || seen.has(label) || options.length >= count) return;
                seen.add(label);
                options.push(word);
            });
            return options;
        };

        const chooseBilingualMeaningDistractors = (target, words = [], count = 3) => {
            const targetLabel = getBilingualMeaningLabel(target);
            const hasEnglishMeaning = (word) => Boolean(cleanCellText(word?.meaning));
            const hasAnyMeaning = (word) => Boolean(getBilingualMeaningLabel(word));
            const nearby = words.filter(word => word.id !== target?.id && word.folderId === target?.folderId);
            const broader = words.filter(word => word.id !== target?.id && word.folderId !== target?.folderId);
            const preferred = [...shuffleArray(nearby), ...shuffleArray(broader)].filter(word => hasEnglishMeaning(word) && hasAnyMeaning(word));
            const fallback = [...shuffleArray(nearby), ...shuffleArray(broader)].filter(word => !hasEnglishMeaning(word) && hasAnyMeaning(word));
            const seen = new Set([targetLabel]);
            const options = [];
            [...preferred, ...fallback].forEach(word => {
                const label = getBilingualMeaningLabel(word);
                if (!label || seen.has(label) || options.length >= count) return;
                seen.add(label);
                options.push(word);
            });
            return options;
        };

        const makeChoiceQuestion = ({ target, words, type = 'recognition', title = 'Vocabulary Challenge' }) => {
            const answerField = type === 'recognition' ? 'mandarin' : 'word';
            const distractors = type === 'recognition'
                ? chooseBilingualMeaningDistractors(target, words, 3)
                : chooseUniqueDistractors(target, words, answerField, 3);
            if (distractors.length < 3 && type !== 'recognition') {
                return makeChoiceQuestion({ target, words, type: 'recognition', title });
            }
            const options = shuffleArray([...distractors, target]).map(word => ({
                id: word.id,
                label: type === 'recognition' ? getBilingualMeaningLabel(word) : cleanCellText(word?.[answerField]),
                mandarin: type === 'recognition' ? cleanCellText(word?.mandarin) : '',
                meaning: type === 'recognition' ? cleanCellText(word?.meaning) : '',
                displayKind: type === 'recognition' ? 'bilingualMeaning' : 'plain',
                correct: word.id === target.id
            }));
            return {
                kind: 'choice',
                type,
                title,
                target,
                prompt:
                    type === 'reverse' ? target.mandarin :
                    type === 'meaning' ? target.meaning || target.mandarin :
                    target.word,
                instruction:
                    type === 'reverse' ? 'Which English word is correct?' :
                    type === 'meaning' ? 'Which word matches this meaning?' :
                    'Which meaning is correct?',
                options
            };
        };

        const makeSpellingQuestion = ({ target, title = 'Knowledge Chest' }) => ({
            kind: 'spelling',
            type: 'spelling',
            title,
            target,
            prompt: target.mandarin || target.meaning || target.word,
            instruction: 'Type the English word'
        });

        const makeContextQuestion = ({ target, words, title = 'Guide Encounter' }) => {
            if (target.meaning) {
                return makeChoiceQuestion({ target, words, type: 'meaning', title });
            }
            return makeChoiceQuestion({ target, words, type: 'reverse', title });
        };

        const updateVocabularyProgress = (progressMap = {}, word, correct, mode = 'recognition') => {
            if (!word?.id) return progressMap;
            const previous = progressMap[word.id] || {
                wordId: word.id,
                seenCount: 0,
                correctCount: 0,
                wrongCount: 0,
                lastSeen: null,
                masteryLevel: 'NEW',
                modeStats: {}
            };
            const modeStats = previous.modeStats || {};
            const modePrevious = modeStats[mode] || { seenCount: 0, correctCount: 0, wrongCount: 0 };
            const next = {
                ...previous,
                seenCount: previous.seenCount + 1,
                correctCount: previous.correctCount + (correct ? 1 : 0),
                wrongCount: previous.wrongCount + (correct ? 0 : 1),
                lastSeen: new Date().toISOString(),
                modeStats: {
                    ...modeStats,
                    [mode]: {
                        seenCount: modePrevious.seenCount + 1,
                        correctCount: modePrevious.correctCount + (correct ? 1 : 0),
                        wrongCount: modePrevious.wrongCount + (correct ? 0 : 1)
                    }
                }
            };
            next.masteryLevel = getMasteryLevel(next);
            return { ...progressMap, [word.id]: next };
        };

        function CategorySelectionScreen({ words, folders = [], onSelect, title, initialFolderId = null }) {
            const validInitialFolderId = initialFolderId && folders.some(folder => folder.id === initialFolderId) ? initialFolderId : null;
            const childFolderCount = (folderId) => folders.filter(folder => folder.parentId === folderId).length;
            const initialFolderIsLeaf = validInitialFolderId ? childFolderCount(validInitialFolderId) === 0 : false;
            const [selectedFolderIds, setSelectedFolderIds] = useState(() => new Set(validInitialFolderId && !initialFolderIsLeaf ? [validInitialFolderId] : []));
            const [currentFolderId, setCurrentFolderId] = useState(validInitialFolderId);

            const folderWords = useMemo(() => {
                const map = new Map();
                words.forEach(word => {
                    if (!word.folderId) return;
                    map.set(word.folderId, (map.get(word.folderId) || 0) + 1);
                });
                return map;
            }, [words]);

            const directChildren = useMemo(() => folders.filter(folder => (folder.parentId || null) === (currentFolderId || null)), [folders, currentFolderId]);
            const breadcrumb = useMemo(() => {
                const byId = new Map(folders.map(folder => [folder.id, folder]));
                const path = [];
                let current = currentFolderId ? byId.get(currentFolderId) : null;
                while (current) {
                    path.unshift(current);
                    current = current.parentId ? byId.get(current.parentId) : null;
                }
                return path;
            }, [folders, currentFolderId]);

            const subtreeWordCount = (folderId) => {
                const ids = getFolderAndDescendantIds(folderId, folders);
                return words.filter(word => word.folderId && ids.includes(word.folderId)).length;
            };

            const selectedWords = useMemo(() => getSelectedWordsForFolders(words, folders, selectedFolderIds), [words, folders, selectedFolderIds]);

            const getSelectionState = (folderId) => {
                const ids = getFolderAndDescendantIds(folderId, folders);
                const wordIds = words.filter(word => word.folderId && ids.includes(word.folderId)).map(word => word.id);
                if (!wordIds.length) return 'empty';
                const selectedWordIds = new Set(selectedWords.map(word => word.id));
                const selectedCount = wordIds.filter(id => selectedWordIds.has(id)).length;
                if (selectedCount === 0) return 'none';
                if (selectedCount === wordIds.length) return 'all';
                return 'partial';
            };

            const toggleFolder = (folderId) => {
                const state = getSelectionState(folderId);
                setSelectedFolderIds(prev => {
                    const next = new Set(prev);
                    const subtreeIds = getFolderAndDescendantIds(folderId, folders);
                    subtreeIds.forEach(id => next.delete(id));
                    if (state !== 'all') next.add(folderId);
                    return next;
                });
            };

            const currentScopeIds = currentFolderId ? getFolderAndDescendantIds(currentFolderId, folders) : folders.filter(folder => !folder.parentId).map(folder => folder.id);
            const currentScopeWordCount = currentFolderId
                ? subtreeWordCount(currentFolderId)
                : words.filter(word => word.folderId && folders.some(folder => !folder.parentId && getFolderAndDescendantIds(folder.id, folders).includes(word.folderId))).length;
            const selectedInScope = currentScopeIds.every(id => getSelectionState(id) === 'all') && currentScopeIds.length > 0;
            const currentFolder = currentFolderId ? folders.find(folder => folder.id === currentFolderId) : null;
            const currentFolderIsLeaf = currentFolder ? childFolderCount(currentFolder.id) === 0 : false;

            const handleSelectAll = () => {
                setSelectedFolderIds(prev => {
                    const next = new Set(prev);
                    const scopeTopIds = currentFolderId ? [currentFolderId] : folders.filter(folder => !folder.parentId).map(folder => folder.id);
                    scopeTopIds.forEach(id => getFolderAndDescendantIds(id, folders).forEach(desc => next.delete(desc)));
                    if (!selectedInScope) scopeTopIds.forEach(id => next.add(id));
                    return next;
                });
            };

            const fallbackCategories = useMemo(() => {
                const cats = new Set(words.filter(word => !word.folderId).map(w => w.category || 'General'));
                return Array.from(cats);
            }, [words]);

            return (
                <div className="flex flex-col min-h-full bg-gray-50 md:h-full md:overflow-hidden">
                    <div className="p-4 pb-2 md:p-6 md:pb-2 md:shrink-0">
                        <h2 className="text-3xl font-black text-gray-800 mb-2">{title}</h2>
                        <p className="text-gray-500 font-medium">Select one or more folders to practice</p>
                        <div className="flex flex-wrap items-center gap-2 mt-4 text-sm font-bold">
                            <button onClick={() => setCurrentFolderId(null)} className={`px-3 py-2 rounded-xl ${!currentFolderId ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-600 border border-indigo-100'}`}>{title.split(':')[0]}</button>
                            {breadcrumb.map(folder => (
                                <React.Fragment key={folder.id}>
                                    <span className="text-gray-300">›</span>
                                    <button onClick={() => setCurrentFolderId(folder.id)} className="px-3 py-2 rounded-xl bg-white text-indigo-600 border border-indigo-100 hover:bg-indigo-50">{folder.name}</button>
                                </React.Fragment>
                            ))}
                        </div>
                    </div>
                    
                    <div className="px-4 py-2 md:px-6 flex flex-wrap items-center justify-between gap-3 md:shrink-0">
                         <div className="flex flex-wrap items-center gap-3">
                         {currentFolderId && (
                            <button onClick={() => setCurrentFolderId(folders.find(folder => folder.id === currentFolderId)?.parentId || null)} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-600 font-bold hover:text-indigo-600 hover:bg-indigo-50 transition-colors">
                                <ChevronLeft size={18} /> Back
                            </button>
                         )}
                          <button onClick={handleSelectAll} className="flex items-center gap-2 text-indigo-600 font-bold hover:text-indigo-800 transition-colors">
                             {selectedInScope ? <CheckSquare size={20} /> : <Square size={20} />}
                             {currentFolderIsLeaf
                                 ? selectedInScope ? "Deselect This Folder" : "Select This Folder"
                                 : selectedInScope ? "Deselect All" : currentFolderId ? `Select All in ${breadcrumb[breadcrumb.length - 1]?.name || 'Folder'}` : "Select All Folders"}
                         </button>
                         </div>
                        <span className="text-sm font-bold text-gray-400">{selectedFolderIds.size} folders selected · {selectedWords.length} words</span>
                    </div>

                    <div className="p-4 md:p-6 md:flex-1 md:overflow-y-auto custom-scrollbar">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                             {directChildren.map(folder => {
                                 const selectionState = getSelectionState(folder.id);
                                 const isSelected = selectionState === 'all';
                                 const isPartial = selectionState === 'partial';
                                 const subfolderCount = childFolderCount(folder.id);
                                 const isLeaf = subfolderCount === 0;
                                 const wordCount = subtreeWordCount(folder.id);
                                 return (
                                     <div key={folder.id} onClick={() => isLeaf ? toggleFolder(folder.id) : setCurrentFolderId(folder.id)} className={`p-6 border-2 rounded-3xl shadow-sm transition-all text-left group relative cursor-pointer ${isSelected ? 'border-indigo-500 bg-indigo-50' : isPartial ? 'border-yellow-300 bg-yellow-50' : 'border-gray-100 bg-white hover:border-indigo-300'}`}>
                                        <div className="flex justify-between items-start mb-4">
                                            <Folder className={`${isSelected ? 'text-indigo-600' : 'text-indigo-400 group-hover:text-indigo-500'} transition-colors`} size={32} />
                                            <button onClick={(e) => { e.stopPropagation(); toggleFolder(folder.id); }} className="w-9 h-9 rounded-xl bg-white border-2 border-gray-100 flex items-center justify-center text-indigo-600 shadow-sm" aria-label={`Select ${folder.name}`}>
                                                {isSelected ? <CheckSquare size={22} /> : isPartial ? <span className="text-xl leading-none">◩</span> : <Square size={22} className="text-gray-300" />}
                                            </button>
                                        </div>
                                         <h3 className={`text-xl font-bold ${isSelected ? 'text-indigo-900' : 'text-gray-700'}`}>{folder.name}</h3>
                                         <p className={`text-sm ${isSelected ? 'text-indigo-600/70' : 'text-gray-400'}`}>
                                             {isLeaf ? `${wordCount} words` : `${wordCount} words · ${subfolderCount} subfolders`}
                                         </p>
                                     </div>
                                 )
                             })}
                             {directChildren.length === 0 && currentFolderIsLeaf && (
                                 <div className="col-span-full bg-white border border-gray-100 rounded-3xl p-8 text-center">
                                     <h3 className="text-xl font-bold text-gray-700">{currentFolder.name}</h3>
                                     <p className="mt-2 text-gray-400 font-bold">This folder contains {currentScopeWordCount} words.</p>
                                     <button onClick={() => toggleFolder(currentFolder.id)} className="mt-5 px-5 py-3 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition-colors">
                                         {selectedInScope ? "Deselect This Folder" : "Select This Folder"}
                                     </button>
                                 </div>
                             )}
                            {!folders.length && fallbackCategories.map(cat => {
                                const isSelected = selectedFolderIds.has(cat);
                                return (
                                    <div key={cat} onClick={() => toggleFolder(cat)} className={`p-6 border-2 rounded-3xl shadow-sm transition-all text-left group relative cursor-pointer ${isSelected ? 'border-indigo-500 bg-indigo-50' : 'border-gray-100 bg-white hover:border-indigo-300'}`}>
                                        <div className="flex justify-between items-start mb-4">
                                            <Folder className="text-indigo-400" size={32} />
                                            {isSelected ? <CheckCircle className="text-indigo-600" size={24} /> : <Square className="text-gray-300" size={24} />}
                                        </div>
                                        <h3 className={`text-xl font-bold ${isSelected ? 'text-indigo-900' : 'text-gray-700'}`}>{cat}</h3>
                                        <p className="text-sm text-gray-400">{words.filter(w => (w.category || 'General') === cat).length} words</p>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                    <div className="p-4 pb-safe md:p-6 bg-white border-t border-gray-100 md:shrink-0">
                        <button onClick={() => onSelect(Array.from(selectedFolderIds))} disabled={selectedWords.length === 0} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all text-lg flex items-center justify-center gap-2">
                            Continue <ChevronRight size={24} />
                        </button>
                    </div>
                </div>
            );
        }

        function WordSelectionScreen({
            words,
            folders = [],
            selectedFolderIds,
            onStart,
            onBack,
            title,
            randomSelection = null,
        }) {
            const selectedSet = useMemo(
                () => new Set(selectedFolderIds),
                [selectedFolderIds],
            );
            const filtered = useMemo(
                () => getSelectedWordsForFolders(words, folders, selectedSet),
                [words, folders, selectedSet],
            );
            const [selectedIds, setSelectedIds] = useState(
                () => new Set(filtered.map(word => word.id)),
            );
            const [randomMenuOpen, setRandomMenuOpen] = useState(false);
            const [randomFeedback, setRandomFeedback] = useState('');

            const toggle = (id) => {
                const next = new Set(selectedIds);
                if (next.has(id)) next.delete(id); else next.add(id);
                setSelectedIds(next);
                setRandomFeedback('');
            };

            const handleSelectAll = () => {
                setSelectedIds(new Set(filtered.map(word => word.id)));
                setRandomMenuOpen(false);
                setRandomFeedback('');
            };

            const handleDeselectAll = () => {
                setSelectedIds(new Set());
                setRandomMenuOpen(false);
                setRandomFeedback('');
            };

            const handleRandomSelection = (count) => {
                const eligible = randomSelection?.isEligible
                    ? filtered.filter(randomSelection.isEligible)
                    : filtered;
                const sampled = sampleRandomWords(
                    eligible,
                    count,
                    Math.random,
                    selectedIds,
                );
                setSelectedIds(new Set(sampled.map(word => word.id)));
                setRandomMenuOpen(false);
                setRandomFeedback(`${sampled.length} words randomly selected`);
            };

            const selectedWordPool = randomSelection ? filtered : words;
            const handleStart = () => {
                onStart(
                    selectedWordPool.filter(word => selectedIds.has(word.id)),
                );
            };

            return (
                <div className="flex flex-col h-full bg-gray-50 overflow-hidden">
                    <div className="p-4 md:p-6 border-b bg-white flex flex-col sm:flex-row justify-between sm:items-center gap-4 shrink-0 shadow-sm z-10">
                        <div className="flex items-center gap-4">
                            <button onClick={onBack} className="p-2 bg-gray-100 hover:bg-indigo-100 text-gray-600 hover:text-indigo-600 rounded-full transition-colors"><ChevronLeft size={24} /></button>
                            <div>
                                <h2 className="text-xl md:text-2xl font-bold text-gray-800">{title}</h2>
                                <p className="text-sm text-gray-500">{selectedFolderIds.length} folder(s) selected · {selectedIds.size} / {filtered.length} words</p>
                                {randomFeedback && (
                                    <p
                                        aria-live="polite"
                                        className="mt-1 text-sm font-semibold text-indigo-600"
                                    >
                                        {randomFeedback}
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2 items-center">
                            {randomSelection && (
                                <div className="relative">
                                    <button
                                        type="button"
                                        aria-haspopup="menu"
                                        aria-expanded={randomMenuOpen}
                                        onClick={() =>
                                            setRandomMenuOpen(open => !open)
                                        }
                                        className="min-h-11 px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl font-bold text-sm hover:bg-indigo-100 transition-colors"
                                    >
                                        Random ▼
                                    </button>
                                    {randomMenuOpen && (
                                        <div
                                            role="menu"
                                            className="absolute left-0 top-full z-30 mt-2 min-w-36 overflow-hidden rounded-xl border border-indigo-100 bg-white p-1 shadow-xl"
                                        >
                                            {randomSelection.counts.map(
                                                count => (
                                                    <button
                                                        key={count}
                                                        type="button"
                                                        role="menuitem"
                                                        onClick={() =>
                                                            handleRandomSelection(
                                                                count,
                                                            )
                                                        }
                                                        className="block min-h-11 w-full rounded-lg px-4 py-2 text-left text-sm font-bold text-indigo-700 hover:bg-indigo-50"
                                                    >
                                                        Random {count}
                                                    </button>
                                                ),
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                            <button
                                onClick={handleSelectAll}
                                className={`${randomSelection ? 'min-h-11 ' : ''}px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl font-bold text-sm hover:bg-indigo-100 transition-colors`}
                            >
                                Select All
                            </button>
                            <button
                                onClick={handleDeselectAll}
                                className={`${randomSelection ? 'min-h-11 ' : ''}px-4 py-2 bg-gray-100 text-gray-600 rounded-xl font-bold text-sm hover:bg-gray-200 transition-colors`}
                            >
                                Clear
                            </button>
                            <button
                                onClick={handleStart}
                                disabled={selectedIds.size === 0}
                                className={`px-6 py-2 bg-indigo-600 text-white rounded-xl font-bold disabled:opacity-50 hover:bg-indigo-700 transition-colors shadow-md flex items-center gap-2 ${randomSelection ? 'min-h-11 sm:ml-2' : 'ml-2'}`}
                            >
                                Start <ChevronRight size={18} />
                            </button>
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 md:p-6 custom-scrollbar pb-safe">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-5xl mx-auto">
                            {filtered.map(w => (
                                <div key={w.id} onClick={() => toggle(w.id)} className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex justify-between items-center bg-white hover:scale-[1.01] ${selectedIds.has(w.id) ? 'border-indigo-500 shadow-sm ring-1 ring-indigo-500' : 'border-gray-100 hover:border-indigo-200'}`}>
                                    <div className="flex-1 mr-4 overflow-hidden">
                                        <div className="flex items-center gap-2 mb-1">
                                            <p className="font-bold text-gray-800 text-lg truncate">{w.word}</p>
                                            <span className="text-[10px] px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full truncate shrink-0 max-w-[100px]">{w.category || 'General'}</span>
                                        </div>
                                        <p className="text-sm text-gray-500 truncate">{w.mandarin} {w.meaning ? `• ${w.meaning}` : ''}</p>
                                    </div>
                                    {selectedIds.has(w.id) ? <CheckSquare className="text-indigo-600 shrink-0" size={24} /> : <Square className="text-gray-300 shrink-0" size={24} />}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            );
        }

        function StudyMode({ words, folders, initialFolderId = null }) {
          const [phase, setPhase] = useState('category');
          const [selectedCategories, setSelectedCategories] = useState([]);
          const [activeWords, setActiveWords] = useState([]);
          const [originalWords, setOriginalWords] = useState([]);
          const [sessionStatus, setSessionStatus] = useState({});
          const [index, setIndex] = useState(0);
          const [isFlipped, setIsFlipped] = useState(false);
          const [copyFeedback, setCopyFeedback] = useState('');
          const [wordStatus, setWordStatus] = useState(() => {
            try {
              return JSON.parse(localStorage.getItem('evm_flashcard_status') || '{}');
            } catch (error) {
              return {};
            }
          });

          useEffect(() => {
            try { localStorage.setItem('evm_flashcard_status', JSON.stringify(wordStatus)); } catch (error) { console.warn('Unable to save flashcard progress.', error); }
          }, [wordStatus]);

          const startSession = (selected, rememberAsOriginal = true) => {
            const nextWords = Array.isArray(selected) ? selected : [];
            setActiveWords(nextWords);
            if (rememberAsOriginal) setOriginalWords(nextWords);
            setSessionStatus({});
            setIndex(0);
            setIsFlipped(false);
            setCopyFeedback('');
            setPhase('studying');
          };

          const markCurrentWord = (status) => {
            if (!activeWords.length) return;
            const currentWord = activeWords[index % activeWords.length];
            const nextSessionStatus = { ...sessionStatus, [currentWord.id]: status };
            setSessionStatus(nextSessionStatus);
            setWordStatus(prev => ({ ...prev, [currentWord.id]: status }));
            setIsFlipped(false);

            const unclassifiedIndex = activeWords.findIndex((item, itemIndex) => (
              itemIndex > index && !nextSessionStatus[item.id]
            ));
            const wrappedUnclassifiedIndex = unclassifiedIndex === -1
              ? activeWords.findIndex(item => !nextSessionStatus[item.id])
              : unclassifiedIndex;
            window.setTimeout(() => {
              if (wrappedUnclassifiedIndex === -1) setPhase('result');
              else setIndex(wrappedUnclassifiedIndex);
            }, 180);
          };

          const copyText = async (text, label) => {
            try {
              if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
              await navigator.clipboard.writeText(text);
            } catch (error) {
              const textarea = document.createElement('textarea');
              textarea.value = text;
              textarea.style.position = 'fixed';
              textarea.style.opacity = '0';
              document.body.appendChild(textarea);
              textarea.focus();
              textarea.select();
              const copied = document.execCommand('copy');
              document.body.removeChild(textarea);
              if (!copied) {
                setCopyFeedback('Copy failed — please select the list and copy it manually.');
                return;
              }
            }
            setCopyFeedback(`${label} copied!`);
            window.setTimeout(() => setCopyFeedback(''), 2200);
          };

          if (!words || words.length === 0) {
            return (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center">
                <BookOpen size={72} className="text-indigo-200 mb-4" />
                <h2 className="text-3xl font-black text-gray-800 mb-2">No words yet</h2>
                <p className="text-gray-500 font-medium max-w-sm">Go to Teacher Input to add vocabulary first.</p>
              </div>
            );
          }

          if (phase === 'category') {
            return <CategorySelectionScreen words={words} folders={folders} initialFolderId={initialFolderId} title="Flashcards: Category" onSelect={(folderIds) => { setSelectedCategories(folderIds); setPhase('setup'); }} />;
          }

          if (phase === 'setup') {
            return <WordSelectionScreen words={words} folders={folders} selectedFolderIds={selectedCategories} title="Select Flashcards" onBack={() => setPhase('category')} onStart={(selected) => {
              startSession(selected, true);
            }} />;
          }

          if (activeWords.length === 0) return <div className="p-10 text-center text-gray-400 font-bold">No words selected.</div>;

          const notYetWords = activeWords.filter(item => sessionStatus[item.id] === 'not_yet');
          const learnedCount = activeWords.filter(item => sessionStatus[item.id] === 'learned').length;
          const notYetCount = notYetWords.length;

          if (phase === 'result') {
            const wordsOnly = notYetWords.map(item => item.word).join('\n');
            const wordsWithMeaning = notYetWords.map((item, itemIndex) => `${itemIndex + 1}. ${formatWordWithMeanings(item)}`).join('\n');
            return (
              <div className="h-full overflow-y-auto bg-gray-50 p-4 pb-safe md:p-8">
                <div className="mx-auto max-w-2xl animate-in fade-in">
                  <div className="rounded-[2rem] border border-gray-100 bg-white p-6 text-center shadow-xl md:p-10">
                    <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-indigo-100 text-indigo-600"><Award size={42} /></div>
                    <p className="mb-2 text-xs font-black uppercase tracking-[0.2em] text-indigo-400">Flashcards Completed</p>
                    <h2 className="mb-6 text-3xl font-black text-gray-800 md:text-4xl">{activeWords.length} Words Reviewed</h2>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-cyan-50 p-4 text-cyan-700"><p className="text-2xl font-black">✓ {learnedCount}</p><p className="text-sm font-bold">Learned</p></div>
                      <div className="rounded-2xl bg-red-50 p-4 text-red-600"><p className="text-2xl font-black">✕ {notYetCount}</p><p className="text-sm font-bold">Not Yet</p></div>
                    </div>
                  </div>

                  <div className="mt-5 rounded-[2rem] border border-gray-100 bg-white p-5 shadow-sm md:p-7">
                    {notYetWords.length ? (
                      <>
                        <h3 className="mb-4 text-2xl font-black text-gray-800">Words You Haven't Learned Yet</h3>
                        <ol className="mb-5 space-y-2">
                          {notYetWords.map((item, itemIndex) => (
                            <li key={item.id} className="rounded-xl bg-red-50/60 px-4 py-3 text-gray-700">
                              <div className="flex items-start gap-2">
                                <span className="shrink-0 font-bold text-red-400">{itemIndex + 1}.</span>
                                <div className="min-w-0">
                                  <p className="break-words font-bold">{item.word}</p>
                                  {getMeaningParts(item).length > 0 && <p className="mt-0.5 break-words text-sm font-medium leading-snug text-gray-400">{getMeaningParts(item).join(' · ')}</p>}
                                </div>
                              </div>
                            </li>
                          ))}
                        </ol>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <button onClick={() => copyText(wordsOnly, 'Words')} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-indigo-100 bg-indigo-50 px-4 py-3 font-black text-indigo-600 hover:bg-indigo-100"><Copy size={20} /> Copy Words Only</button>
                          <button onClick={() => copyText(wordsWithMeaning, 'Words + meaning')} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-cyan-100 bg-cyan-50 px-4 py-3 font-black text-cyan-700 hover:bg-cyan-100"><Copy size={20} /> Copy Words + Meaning</button>
                        </div>
                        {copyFeedback && <p className={`mt-3 text-center text-sm font-black ${copyFeedback.startsWith('Copy failed') ? 'text-red-500' : 'text-emerald-600'}`}>{copyFeedback}</p>}
                      </>
                    ) : (
                      <div className="py-5 text-center"><p className="text-4xl">🎉</p><h3 className="mt-3 text-2xl font-black text-emerald-600">All words learned!</h3><p className="mt-1 font-medium text-gray-400">Perfect work in this session.</p></div>
                    )}
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {notYetWords.length > 0 && <button onClick={() => startSession(notYetWords, false)} className="min-h-14 rounded-2xl bg-red-500 px-4 py-3 font-black text-white shadow-md hover:bg-red-600">Review Not Yet</button>}
                    <button onClick={() => startSession(originalWords.length ? originalWords : activeWords, true)} className="min-h-14 rounded-2xl bg-indigo-600 px-4 py-3 font-black text-white shadow-md hover:bg-indigo-700">Study Again</button>
                    <button onClick={() => { setPhase('category'); setActiveWords([]); setOriginalWords([]); setSessionStatus({}); setIndex(0); }} className="min-h-14 rounded-2xl border-2 border-gray-200 bg-white px-4 py-3 font-black text-gray-600 hover:bg-gray-100">Back to Folders</button>
                  </div>
                </div>
              </div>
            );
          }

          const current = activeWords[index % activeWords.length];
          const currentStatus = sessionStatus[current.id];

          return (
            <div className="flex flex-col h-full max-w-2xl mx-auto w-full p-4 md:p-8 animate-in fade-in">
              <div className="flex items-center justify-between gap-4 mb-6 shrink-0">
                <button onClick={() => { setPhase('category'); setIndex(0); setIsFlipped(false); }} className="flex items-center gap-2 px-4 py-2 bg-white text-gray-600 hover:text-indigo-600 rounded-xl font-bold shadow-sm border border-gray-100 transition-colors">
                  <ChevronLeft size={20} /> Folders
                </button>
                <div className="text-right">
                  <p className="text-xs font-black uppercase tracking-widest text-indigo-400">Flashcards</p>
                  <p className="text-sm font-bold text-gray-400">{selectedCategories.length} folder(s) • {activeWords.length} word(s)</p>
                  <p className="text-xs font-black text-gray-400 mt-1">
                    <span className="text-cyan-600">✓ {learnedCount}</span>
                    <span className="mx-1">/</span>
                    <span className="text-red-500">✕ {notYetCount}</span>
                  </p>
                </div>
              </div>

              <div className="flex-1 perspective-1000 relative min-h-[350px]">
                <div className={`relative w-full h-full transition-all duration-500 preserve-3d cursor-pointer ${isFlipped ? 'rotate-y-180' : ''}`}
                     onClick={() => setIsFlipped(!isFlipped)}>
                  <div className={`absolute inset-0 backface-hidden bg-white border-4 rounded-[2.5rem] shadow-xl flex flex-col items-center justify-center p-8 text-center ${currentStatus === 'learned' ? 'border-cyan-100' : currentStatus === 'not_yet' ? 'border-red-100' : 'border-indigo-50'}`}>
                    {currentStatus && (
                      <div className={`absolute top-5 right-5 px-3 py-1 rounded-full text-xs font-black flex items-center gap-1 ${currentStatus === 'learned' ? 'bg-cyan-50 text-cyan-600' : 'bg-red-50 text-red-500'}`}>
                        {currentStatus === 'learned' ? <CheckCircle size={16} /> : <X size={16} />}
                        {currentStatus === 'learned' ? 'Learned' : 'Not Yet'}
                      </div>
                    )}
                    <span className="text-indigo-400 text-xs font-black uppercase tracking-widest mb-4">Vocabulary</span>
                    <h2 className="text-4xl md:text-6xl font-black text-gray-800 mb-6 break-words">{current.word}</h2>
                    {current.pronunciation && <p className="text-indigo-500 font-mono text-lg mb-8">/{current.pronunciation}/</p>}
                    <button onClick={(e) => { e.stopPropagation(); playAudio(current.word, 'en-US'); }} className="p-4 bg-indigo-50 text-indigo-600 rounded-full hover:scale-110 transition-transform">
                      <Volume2 size={32} />
                    </button>
                    <p className="text-xs text-gray-300 font-bold mt-6">Tap card to flip</p>
                  </div>
                  <div className="absolute inset-0 backface-hidden bg-indigo-600 text-white rounded-[2.5rem] shadow-xl flex flex-col items-center justify-center p-8 text-center rotate-y-180">
                    {currentStatus && (
                      <div className={`absolute top-5 right-5 px-3 py-1 rounded-full text-xs font-black flex items-center gap-1 ${currentStatus === 'learned' ? 'bg-cyan-400/20 text-cyan-100' : 'bg-red-400/20 text-red-100'}`}>
                        {currentStatus === 'learned' ? <CheckCircle size={16} /> : <X size={16} />}
                        {currentStatus === 'learned' ? 'Learned' : 'Not Yet'}
                      </div>
                    )}
                    <span className="text-indigo-200 text-xs font-black uppercase tracking-widest mb-4">Translation</span>
                    <h2 className="text-4xl md:text-5xl font-bold mb-6 break-words">{current.mandarin}</h2>
                    {current.meaning && (
                        <div className="bg-white/10 p-4 rounded-2xl w-full max-w-sm mb-6">
                            <p className="text-sm text-indigo-200 uppercase font-bold mb-1">Meaning</p>
                            <p className="text-lg italic">"{current.meaning}"</p>
                        </div>
                    )}
                    <button onClick={(e) => { e.stopPropagation(); playAudio(current.mandarin, 'zh-CN'); }} className="p-4 bg-white/20 text-white rounded-full hover:scale-110 transition-transform">
                      <Volume2 size={32} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-6 shrink-0 grid grid-cols-2 gap-3">
                <button onClick={() => markCurrentWord('learned')} className={`py-4 rounded-2xl font-black shadow-md border-2 transition-all flex items-center justify-center gap-2 ${currentStatus === 'learned' ? 'bg-cyan-500 text-white border-cyan-500 scale-[1.02]' : 'bg-white text-cyan-600 border-cyan-100 hover:bg-cyan-50'}`}>
                  <CheckCircle size={24} /> 已学会
                </button>
                <button onClick={() => markCurrentWord('not_yet')} className={`py-4 rounded-2xl font-black shadow-md border-2 transition-all flex items-center justify-center gap-2 ${currentStatus === 'not_yet' ? 'bg-red-500 text-white border-red-500 scale-[1.02]' : 'bg-white text-red-500 border-red-100 hover:bg-red-50'}`}>
                  <X size={24} /> 还没学会
                </button>
              </div>

              <div className="flex justify-between items-center mt-5 shrink-0">
                <button onClick={() => { setIndex(i => (i - 1 + activeWords.length) % activeWords.length); setIsFlipped(false); }} className="p-5 rounded-2xl bg-white text-gray-400 hover:text-indigo-600 shadow-md transition-all"><ChevronLeft size={32}/></button>
                <div className="text-gray-400 font-bold bg-white px-6 py-2 rounded-full shadow-inner">{index + 1} / {activeWords.length}</div>
                <button onClick={() => { setIndex(i => (i + 1) % activeWords.length); setIsFlipped(false); }} className="p-5 rounded-2xl bg-white text-gray-400 hover:text-indigo-600 shadow-md transition-all"><ChevronRight size={32}/></button>
              </div>
            </div>
          );
        }

        function QuizMode({ words, folders, setIsDirty, username, playerId }) {
          const [phase, setPhase] = useState('category'); 
          const [selectedCategories, setSelectedCategories] = useState([]);
          const [currentQ, setCurrentQ] = useState(0);
          const [score, setScore] = useState(0);
          const [selectedOption, setSelectedOption] = useState(null);
          const [isCorrect, setIsCorrect] = useState(null);
          const [activeWords, setActiveWords] = useState([]); 
          const [showQuitConfirm, setShowQuitConfirm] = useState(false);
          const [questionTypes, setQuestionTypes] = useState([]);
          const [sentenceFeedback, setSentenceFeedback] = useState(null);
          const advanceTimer = useRef(null);
          const answeredQuestions = useRef(new Set());
          const { sessionXp, feedback: xpFeedback, prepareChallenge, recordAnswer, resetSessionXp } = useLearningXp(playerId, 'quiz');
          const [quizRun, setQuizRun] = useState(0);
          const [verifiedState, setVerifiedState] = useState({ key: '', loading: true, challenge: null });
          const questionWord = activeWords[currentQ];
          const questionType = questionTypes[currentQ] || 'ENG_TO_MAN';
          const questionKey = `${quizRun}:${currentQ}:${questionWord?.id || ''}:${questionType}`;
          const challengeReady = verifiedState.key === questionKey && !verifiedState.loading;
          const verifiedQuestion = challengeReady ? verifiedState.challenge : null;
          const preparingXp = phase === 'playing' && !challengeReady;

          useEffect(() => {
            if (phase !== 'playing' || !questionWord) return undefined;
            let active = true;
            setVerifiedState({ key: questionKey, loading: true, challenge: null });
            void prepareChallenge(questionWord.id, quizServerType(questionType)).then(challenge => {
              if (!active) return;
              setVerifiedState({ key: questionKey, loading: false,
                challenge: challengeMatchesWord(challenge, questionWord) ? challenge : null });
            });
            return () => { active = false; };
          }, [phase, questionKey, questionWord, questionType, prepareChallenge]);

          const cancelPendingAdvance = () => {
            if (advanceTimer.current) clearTimeout(advanceTimer.current);
            advanceTimer.current = null;
          };

          const resetQuizToCategory = () => {
            cancelPendingAdvance();
            answeredQuestions.current.clear();
            resetSessionXp();
            setVerifiedState({ key: '', loading: true, challenge: null });
            setShowQuitConfirm(false);
            setSelectedCategories([]);
            setActiveWords([]);
            setQuestionTypes([]);
            setCurrentQ(0);
            setScore(0);
            setSelectedOption(null);
            setIsCorrect(null);
            setSentenceFeedback(null);
            setPhase('category');
          };

          useEffect(() => {
            if (setIsDirty) setIsDirty(phase === 'playing');
          }, [phase, setIsDirty]);

          useEffect(() => {
            if (phase === 'playing' && questionTypes[currentQ] === 'AUDIO_TO_ENG') {
                const timeout = setTimeout(() => playAudio(activeWords[currentQ].word, 'en-US'), 400);
                return () => clearTimeout(timeout);
            }
          }, [currentQ, phase, questionTypes, activeWords]);

          useEffect(() => () => cancelPendingAdvance(), []);

          const options = useMemo(() => {
            if (activeWords.length === 0 || !activeWords[currentQ]) return [];
            const target = activeWords[currentQ];
            const others = words.filter(w => w.id !== target.id);
            const incorrect = shuffleArray(others).slice(0, 3);
            return shuffleArray([...incorrect, target]);
          }, [currentQ, activeWords, words]);

          const advanceQuestion = (delay) => {
            cancelPendingAdvance();
            advanceTimer.current = setTimeout(() => {
                advanceTimer.current = null;
                if (currentQ < activeWords.length - 1) {
                    setCurrentQ(q => q + 1);
                    setSelectedOption(null);
                    setIsCorrect(null);
                    setSentenceFeedback(null);
                } else {
                    setPhase('result');
                }
            }, delay);
          };

          const handleAnswer = (opt) => {
            if (preparingXp || selectedOption || answeredQuestions.current.has(currentQ)) return;
            answeredQuestions.current.add(currentQ);
            setSelectedOption(opt);
            const correct = verifiedQuestion
              ? optionCorrectForWord(opt, activeWords[currentQ], verifiedQuestion.question_type)
              : opt.id === activeWords[currentQ].id;
            setIsCorrect(correct);
            if (verifiedQuestion) void recordAnswer(verifiedQuestion, opt.token);
            if (correct) { setScore(s => s + 1); playSoundEffect('correct'); }
            else playSoundEffect('wrong');
            advanceQuestion(1500);
          };

          const handleSentenceCheck = (correct, actualText) => {
            if (preparingXp || sentenceFeedback !== null || answeredQuestions.current.has(currentQ)) return;
            answeredQuestions.current.add(currentQ);
            setSentenceFeedback(correct);
            if (verifiedQuestion) void recordAnswer(verifiedQuestion, actualText);
            if (correct) {
              setScore(s => s + 1);
              playSoundEffect('correct');
            } else {
              playSoundEffect('wrong');
            }
            advanceQuestion(correct ? 1400 : 2100);
          };

          if (phase === 'category') return <CategorySelectionScreen words={words} folders={folders} title="Quiz: Category" onSelect={(folderIds) => { setSelectedCategories(folderIds); setPhase('setup'); }} />;
          if (phase === 'setup') return <WordSelectionScreen words={words} folders={folders} selectedFolderIds={selectedCategories} title="Select Words" onBack={resetQuizToCategory} onStart={(sw) => {
              const shuffled = shuffleArray(sw);
              answeredQuestions.current.clear();
              resetSessionXp();
              setQuizRun(run => run + 1);
              setVerifiedState({ key: '', loading: true, challenge: null });
              setActiveWords(shuffled); 
              
              setQuestionTypes(assignQuizQuestionTypes(shuffled));

              setCurrentQ(0); 
              setScore(0); 
              setSelectedOption(null);
              setIsCorrect(null);
              setSentenceFeedback(null);
              setPhase('playing'); 
          }} />;
          
          if (phase === 'result') {
            const isPerfect = score === activeWords.length;
            return (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center animate-in zoom-in relative overflow-hidden">
                  <CelebrationUI show={isPerfect} />
                  <div className={`celebration-card flex flex-col items-center ${isPerfect ? 'bg-white/85 backdrop-blur-sm rounded-[2rem] px-8 py-8 shadow-xl border border-yellow-100' : ''}`}>
                      <div className="relative mb-6">
                          {isPerfect && <span className="medal-shine" />}
                          <Award size={88} className={`${isPerfect ? 'text-yellow-500' : 'text-indigo-500'} relative z-10`} />
                      </div>
                      <h2 className={`text-4xl md:text-5xl font-black mb-2 ${isPerfect ? 'celebration-title-glow text-yellow-600' : ''}`}>
                          {isPerfect ? 'Amazing! Perfect Score!' : 'Quiz Finished!'}
                      </h2>
                      {isPerfect && <p className="text-lg md:text-xl font-black text-emerald-600 mb-3">You got everything correct!</p>}
                      <div className="mb-3 px-4 py-2 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-full text-sm font-black">Student: {username || 'Student'}</div>
                      <p className="text-2xl font-bold text-indigo-600 mb-8">Score: {score} / {activeWords.length}</p>
                      {playerId && <SessionXpLine amount={sessionXp} className="mb-5" />}
                      <button onClick={resetQuizToCategory} className="px-10 py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg hover:bg-indigo-700 transition-colors">New Quiz</button>
                  </div>
              </div>
            );
          }

          const qWord = activeWords[currentQ];
          const qType = questionTypes[currentQ] || 'ENG_TO_MAN';
          const shownOptions = verifiedQuestion ? verifiedQuestion.options : options;
          const shownPrompt = verifiedQuestion?.prompt;
          const optionIsCorrect = (opt) => verifiedQuestion
            ? optionCorrectForWord(opt, qWord, verifiedQuestion.question_type)
            : opt.id === qWord.id;
          const optionIsSelected = (opt) => verifiedQuestion
            ? opt.token === selectedOption?.token : opt.id === selectedOption?.id;

          return (
            <div className={qType === SENTENCE_BUILDER ? 'min-h-full max-w-4xl mx-auto w-full p-3 md:p-8 relative pb-safe' : 'h-full flex flex-col max-w-2xl mx-auto p-3 md:p-8 relative overflow-hidden pb-safe'}>
                <LearningXpToast feedback={xpFeedback} />
                {playerId && <p role="status" className="mb-2 text-center text-xs font-bold text-indigo-500">{preparingXp ? 'Preparing verified XP…' : verifiedQuestion ? 'Verified XP challenge' : 'Practice only · verified XP unavailable'}</p>}
                {showQuitConfirm && (
                    <div className="absolute inset-0 z-50 bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-8 animate-in fade-in rounded-2xl">
                        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
                            <AlertCircle size={32} className="text-red-500" />
                        </div>
                        <h3 className="text-2xl font-black text-gray-800 mb-2">Quit Quiz?</h3>
                        <p className="text-gray-500 mb-6 text-center">Your score will not be saved. Are you sure?</p>
                        <div className="flex gap-4 w-full max-w-sm">
                            <button onClick={() => setShowQuitConfirm(false)} className="flex-1 py-4 rounded-xl border-2 border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50">Cancel</button>
                            <button onClick={resetQuizToCategory} className="flex-1 py-4 rounded-xl bg-red-500 text-white font-bold shadow-lg hover:bg-red-600">Quit</button>
                        </div>
                    </div>
                )}
                <div className="flex justify-between items-center mb-3 md:mb-6 text-gray-400 font-bold bg-white px-4 md:px-6 py-2 md:py-3 rounded-full border shadow-sm shrink-0 text-sm md:text-base">
                    <span>Question {currentQ + 1} / {activeWords.length}</span>
                    <div className="flex items-center gap-4">
                        <span className="text-indigo-600">Score: {score}</span>
                        <button onClick={() => setShowQuitConfirm(true)} className="flex items-center gap-1 text-red-500 hover:text-red-600 transition-colors border-l pl-4">
                            <X size={18} /> Quit
                        </button>
                    </div>
                </div>
                
                {qType !== SENTENCE_BUILDER && <div className="bg-white rounded-3xl md:rounded-[2.5rem] p-4 md:p-10 shadow-xl border border-gray-100 text-center mb-3 md:mb-8 min-h-[140px] md:min-h-[220px] flex flex-col justify-center items-center shrink-0">
                    <span className="text-indigo-400 text-xs font-black uppercase tracking-widest block mb-4">
                        {qType === 'ENG_TO_MAN' && "Translate to Mandarin"}
                        {qType === 'MAN_TO_ENG' && "Translate to English"}
                        {qType === 'MEANING_TO_ENG' && "What is the word?"}
                        {qType === 'AUDIO_TO_ENG' && "Listen & Choose"}
                    </span>
                    
                    {qType === 'ENG_TO_MAN' && <h2 className="text-4xl md:text-5xl font-black text-gray-800 mb-6 break-words">{shownPrompt?.word ?? qWord.word}</h2>}
                    {qType === 'MAN_TO_ENG' && <h2 className="text-2xl md:text-5xl font-black text-gray-800 mb-3 md:mb-6 break-words leading-tight">{shownPrompt?.mandarin ?? qWord.mandarin}</h2>}
                    {qType === 'MEANING_TO_ENG' && <h2 className="text-xl md:text-3xl font-bold text-gray-600 mb-3 md:mb-6 italic break-words leading-tight">"{shownPrompt?.meaning ?? qWord.meaning}"</h2>}
                    {qType === 'AUDIO_TO_ENG' && (
                        <button onClick={() => playAudio(qWord.word, 'en-US')} className="p-4 md:p-6 bg-indigo-50 text-indigo-600 rounded-full hover:bg-indigo-100 transition-all shadow-sm animate-pulse mb-2 md:mb-4">
                            <Volume2 size={40} />
                        </button>
                    )}

                    {(qType === 'ENG_TO_MAN' || qType === 'MAN_TO_ENG') && (
                        <button onClick={() => playAudio(qType === 'ENG_TO_MAN' ? qWord.word : qWord.mandarin, qType === 'ENG_TO_MAN' ? 'en-US' : 'zh-CN')} className="text-indigo-200 hover:text-indigo-500 transition-colors">
                            <Volume2 size={32} />
                        </button>
                    )}
                    {qType === 'AUDIO_TO_ENG' && <span className="text-xs text-gray-400 font-bold">Click to replay</span>}
                </div>
                }
                
                {qType === SENTENCE_BUILDER && preparingXp ? <div className="rounded-2xl bg-indigo-50 p-6 text-center font-bold text-indigo-600">Preparing question…</div> : qType === SENTENCE_BUILDER ? (
                    <SentenceBuilderQuestion
                      key={`${qWord.id}-${currentQ}`}
                      word={qWord}
                      feedback={sentenceFeedback}
                      onCheck={handleSentenceCheck}
                      onListen={() => playAudio(qWord.word, 'en-US')}
                      challengeTiles={verifiedQuestion?.options}
                    />
                ) : <div className="grid grid-cols-2 gap-2 md:gap-4 pb-2 flex-1 min-h-0">
                    {shownOptions.map(opt => {
                        let style = "bg-white border-2 border-gray-100 text-gray-700 hover:border-indigo-300 hover:shadow-md";
                        if (selectedOption) {
                            if (optionIsCorrect(opt)) style = "bg-green-500 border-green-500 text-white shadow-lg scale-[1.02]";
                            else if (optionIsSelected(opt)) style = "bg-red-500 border-red-500 text-white scale-[0.98]";
                            else style = "opacity-50 bg-gray-50 border-transparent scale-[0.98]";
                        }
                        return (
                            <button key={opt.token || opt.id} disabled={preparingXp || !!selectedOption} onClick={() => handleAnswer(opt)} className={`p-3 md:p-6 rounded-2xl text-sm md:text-xl font-bold transition-all min-h-[82px] md:min-h-[120px] flex items-center justify-center leading-tight break-words ${style}`}>
                                {qType === 'ENG_TO_MAN' && verifiedQuestion ? [opt.meaning, opt.mandarin].filter(Boolean).join(' · ') : qType === 'ENG_TO_MAN' ? opt.mandarin : opt.word}
                            </button>
                        );
                    })}
                </div>}
            </div>
          );
        }

        const VirtualKeyboard = ({ onKeyPress, onBackspace, onSubmit, disabled = false, submitText = "ENTER", autoHideUI = false }) => {
          const [showUI, setShowUI] = useState(true);
          const [mode, setMode] = useState('letters');

          const letterRows = [
              ['q','w','e','r','t','y','u','i','o','p'],
              ['a','s','d','f','g','h','j','k','l'],
              ['z','x','c','v','b','n','m']
          ];

          const symbolRows = [
              ['1','2','3','%'],
              ['4','5','6','-'],
              ['7','8','9','...'],
              [',','0','=','.' ]
          ];

          const allowedPhysicalKeys = /^[a-zA-Z0-9\s\-'.!,?#%+*\/=@£&_":;()]+$/;

          useEffect(() => {
              if (autoHideUI) {
                  const hasTouch = window.matchMedia("(any-pointer: coarse)").matches;
                  const isMobileUA = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
                  setShowUI(hasTouch || isMobileUA);
              }
          }, [autoHideUI]);

          useEffect(() => {
             const handlePhysicalKey = (e) => {
                 if (disabled || e.ctrlKey || e.metaKey || e.altKey) return;
                 if (e.key === 'Backspace') {
                     e.preventDefault();
                     onBackspace();
                 } else if (e.key === 'Enter') {
                     e.preventDefault();
                     onSubmit();
                 } else if (e.key === ' ') {
                     e.preventDefault();
                     onKeyPress(' ');
                 } else if (e.key.length === 1 && allowedPhysicalKeys.test(e.key)) {
                     e.preventDefault();
                     onKeyPress(/[a-zA-Z]/.test(e.key) ? e.key.toLowerCase() : e.key);
                 }
             };
             window.addEventListener('keydown', handlePhysicalKey);
             return () => window.removeEventListener('keydown', handlePhysicalKey);
          }, [onKeyPress, onBackspace, onSubmit, disabled]);

          if (!showUI) return null;

          const baseBtnClass = "bg-white text-gray-800 shadow-[0_4px_0_#d1d5db] active:translate-y-1 active:shadow-none hover:bg-gray-50 disabled:opacity-50";
          const modeBtnClass = "bg-gray-400 text-white shadow-[0_4px_0_#9ca3af] active:translate-y-1 active:shadow-none hover:bg-gray-500";

          const renderKey = (key, extraClass = '') => (
              <button key={key} disabled={disabled} onClick={() => !disabled && onKeyPress(key)} className={`${extraClass || 'flex-1'} h-10 md:h-14 rounded-lg md:rounded-xl text-lg md:text-2xl font-bold transition-all ${baseBtnClass}`}>
                  {key === '...' ? '…' : key}
              </button>
          );

          return (
              <div className="w-full p-2 md:p-4 rounded-t-2xl md:rounded-2xl shrink-0 mt-auto bg-gray-200 pb-safe">
                  <div className="flex flex-col gap-2 md:gap-3 max-w-3xl mx-auto">
                      {mode === 'letters' ? (
                          <>
                              {letterRows.map((row, i) => (
                                  <div key={i} className={`flex justify-center gap-1 md:gap-2 ${i === 1 ? 'px-4 md:px-8' : i === 2 ? 'px-8 md:px-16' : ''}`}>
                                      {row.map(key => (
                                          <button key={key} disabled={disabled} onClick={() => !disabled && onKeyPress(key)} className={`flex-1 h-10 md:h-14 rounded-lg md:rounded-xl text-lg md:text-2xl font-bold uppercase transition-all ${baseBtnClass}`}>
                                              {key}
                                          </button>
                                      ))}
                                  </div>
                              ))}
                              <div className="flex justify-center gap-1 md:gap-2 mt-1">
                                  <button onClick={() => setMode('symbols')} disabled={disabled} className={`flex-[2] h-10 md:h-14 rounded-lg md:rounded-xl text-sm md:text-xl font-black transition-all ${modeBtnClass}`}>
                                      ?123
                                  </button>
                                  <button onClick={() => !disabled && onKeyPress(' ')} disabled={disabled} className={`flex-[5] h-10 md:h-14 rounded-lg md:rounded-xl text-sm md:text-xl font-bold uppercase transition-all ${baseBtnClass}`}>
                                      SPACE
                                  </button>
                                  <button onClick={() => !disabled && onBackspace()} disabled={disabled} className="flex-[2] h-10 md:h-14 rounded-lg md:rounded-xl flex justify-center items-center transition-all bg-gray-400 text-white shadow-[0_4px_0_#9ca3af] active:translate-y-1 active:shadow-none hover:bg-gray-500 disabled:opacity-50">
                                      <Delete size={24} />
                                  </button>
                                  <button onClick={() => !disabled && onSubmit()} disabled={disabled} className={`flex-[2.5] h-10 md:h-14 rounded-lg md:rounded-xl text-sm md:text-xl font-black uppercase transition-all ${disabled ? 'opacity-50 cursor-not-allowed grayscale' : ''} bg-indigo-600 text-white shadow-[0_4px_0_#4338ca] active:translate-y-1 active:shadow-none hover:bg-indigo-700`}>
                                      {submitText}
                                  </button>
                              </div>
                          </>
                      ) : (
                          <>
                              <div className="grid grid-cols-4 gap-1 md:gap-2">
                                  {symbolRows.flat().map(key => renderKey(key, 'w-full'))}
                              </div>
                              <div className="grid grid-cols-6 gap-1 md:gap-2">
                                  {["'", '"', '!', '?', ':', ';'].map(key => renderKey(key, 'w-full'))}
                              </div>
                              <div className="flex justify-center gap-1 md:gap-2 mt-1">
                                  <button onClick={() => setMode('letters')} disabled={disabled} className={`flex-[2] h-10 md:h-14 rounded-lg md:rounded-xl text-sm md:text-xl font-black transition-all ${modeBtnClass}`}>
                                      ABC
                                  </button>
                                  <button onClick={() => !disabled && onKeyPress(' ')} disabled={disabled} className={`flex-[4] h-10 md:h-14 rounded-lg md:rounded-xl text-sm md:text-xl font-bold uppercase transition-all ${baseBtnClass}`}>
                                      SPACE
                                  </button>
                                  <button onClick={() => !disabled && onBackspace()} disabled={disabled} className="flex-[2] h-10 md:h-14 rounded-lg md:rounded-xl flex justify-center items-center transition-all bg-gray-400 text-white shadow-[0_4px_0_#9ca3af] active:translate-y-1 active:shadow-none hover:bg-gray-500 disabled:opacity-50">
                                      <Delete size={24} />
                                  </button>
                                  <button onClick={() => !disabled && onSubmit()} disabled={disabled} className={`flex-[2.5] h-10 md:h-14 rounded-lg md:rounded-xl text-sm md:text-xl font-black uppercase transition-all ${disabled ? 'opacity-50 cursor-not-allowed grayscale' : ''} bg-indigo-600 text-white shadow-[0_4px_0_#4338ca] active:translate-y-1 active:shadow-none hover:bg-indigo-700`}>
                                      {submitText}
                                  </button>
                              </div>
                          </>
                      )}
                  </div>
              </div>
          );
        };

        function SpellingMode({ words, folders, setIsDirty, username, playerId }) {
          const [phase, setPhase] = useState('category');
          const [selectedCategories, setSelectedCategories] = useState([]);
          const [activeWords, setActiveWords] = useState([]);
          const [currentIndex, setCurrentIndex] = useState(0);
          const [userInput, setUserInput] = useState('');
          const [userAnswers, setUserAnswers] = useState({});
          const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
          const [timer, setTimer] = useState(0);
          const [isTimerRunning, setIsTimerRunning] = useState(false);
          const [finalTime, setFinalTime] = useState("0:00");
          const [showQuitConfirm, setShowQuitConfirm] = useState(false);
          const inputDisplayRef = useRef(null);
          const submitted = useRef(false);
          const { sessionXp, feedback: xpFeedback, prepareChallenge, recordAnswer, resetSessionXp } = useLearningXp(playerId, 'spelling');
          const challengeCache = useRef(new Map());
          const [challengeStatus, setChallengeStatus] = useState({ index: -1, wordId: '', loading: true, challenge: null });
          const currentWord = activeWords[currentIndex];
          const currentReady = challengeStatus.index === currentIndex && challengeStatus.wordId === currentWord?.id && !challengeStatus.loading;
          const preparingSpellingXp = phase === 'playing' && !currentReady;
          const currentSpellingChallenge = currentReady ? challengeStatus.challenge : null;

          useEffect(() => {
            if (phase !== 'playing' || !currentWord) return undefined;
            const cached = challengeCache.current.get(currentIndex);
            if (cached?.wordId === currentWord.id) {
              setChallengeStatus({ index: currentIndex, wordId: currentWord.id, loading: false, challenge: cached.challenge });
              return undefined;
            }
            let active = true;
            setChallengeStatus({ index: currentIndex, wordId: currentWord.id, loading: true, challenge: null });
            void prepareChallenge(currentWord.id, 'SPELLING').then(challenge => {
              if (!active) return;
              const verified = challengeMatchesWord(challenge, currentWord) ? challenge : null;
              challengeCache.current.set(currentIndex, { wordId: currentWord.id, challenge: verified });
              setChallengeStatus({ index: currentIndex, wordId: currentWord.id, loading: false, challenge: verified });
            });
            return () => { active = false; };
          }, [phase, currentIndex, currentWord, prepareChallenge]);

          useEffect(() => {
            if (setIsDirty) setIsDirty(phase === 'playing');
          }, [phase, setIsDirty]);

          useEffect(() => {
            const box = inputDisplayRef.current;
            if (box) box.scrollLeft = box.scrollWidth;
          }, [userInput]);

          useEffect(() => {
            let interval;
            if (phase === 'playing' && isTimerRunning) {
              interval = setInterval(() => setTimer(prev => prev + 1), 1000);
            }
            return () => clearInterval(interval);
          }, [isTimerRunning, phase]);

          const handleStart = (selected) => {
              submitted.current = false;
              resetSessionXp();
              challengeCache.current.clear();
              setChallengeStatus({ index: -1, wordId: '', loading: true, challenge: null });
              setActiveWords(shuffleArray(selected));
              setCurrentIndex(0);
              setUserAnswers({});
              setUserInput('');
              setTimer(0);
              setIsTimerRunning(true);
              setPhase('playing');
          };

          const handleVirtualKeyPress = (char) => setUserInput(prev => prev + char);
          const handleVirtualBackspace = () => setUserInput(prev => prev.slice(0, -1));

          const goToNext = () => {
            if (preparingSpellingXp) return;
            setUserAnswers({ ...userAnswers, [currentIndex]: userInput });
            if (currentIndex < activeWords.length - 1) {
                setCurrentIndex(prev => prev + 1);
                setUserInput(userAnswers[currentIndex + 1] || '');
            } else {
                setShowConfirmSubmit(true);
            }
          };

          const goToPrev = () => {
              if (currentIndex > 0) {
                  setUserAnswers({ ...userAnswers, [currentIndex]: userInput });
                  setCurrentIndex(prev => prev - 1);
                  setUserInput(userAnswers[currentIndex - 1] || '');
              }
          };

          const confirmSubmit = () => {
            if (submitted.current) return;
            submitted.current = true;
            const completedAnswers = { ...userAnswers, [currentIndex]: userInput };
            setUserAnswers(completedAnswers);
            activeWords.forEach((word, idx) => {
              const challenge = challengeCache.current.get(idx)?.challenge;
              if (challenge) void recordAnswer(challenge, completedAnswers[idx] || '');
            });
            setIsTimerRunning(false);
            const formattedTime = formatTime(timer);
            setFinalTime(formattedTime);
            setShowConfirmSubmit(false);
            setPhase('result');
          };

          const getScore = () => {
              let correctCount = 0;
              activeWords.forEach((word, idx) => {
                  const ans = (idx === currentIndex && !showConfirmSubmit) ? userInput : (userAnswers[idx] || '');
                  if (normalizeAnswer(ans) === normalizeAnswer(word.word)) correctCount++;
              });
              return correctCount;
          };

          if (phase === 'category') return <CategorySelectionScreen words={words} folders={folders} title="Spelling: Category" onSelect={(folderIds) => { setSelectedCategories(folderIds); setPhase('setup'); }} />;
          if (phase === 'setup') return <WordSelectionScreen words={words} folders={folders} selectedFolderIds={selectedCategories} title="Start Spelling" onBack={() => setPhase('category')} onStart={handleStart} />;

          if (phase === 'result') {
              const finalScore = getScore();
              const isPerfect = finalScore === activeWords.length;
              const mistakes = activeWords.map((word, idx) => ({
                  word,
                  ans: userAnswers[idx] || '',
                  isCorrect: normalizeAnswer(userAnswers[idx] || '') === normalizeAnswer(word.word)
              })).filter(item => !item.isCorrect);

              return (
                  <div className="h-full flex flex-col items-center p-4 md:p-8 text-center animate-in zoom-in overflow-y-auto custom-scrollbar relative">
                      <CelebrationUI show={isPerfect} />
                      <div className={`max-w-2xl w-full flex flex-col items-center celebration-card ${isPerfect ? 'bg-white/85 backdrop-blur-sm rounded-[2rem] px-5 md:px-8 py-8 shadow-xl border border-yellow-100' : ''}`}>
                          <div className="relative mb-4">
                              {isPerfect && <span className="medal-shine" />}
                              <Award size={88} className={`${isPerfect ? 'text-yellow-500' : 'text-indigo-500'} relative z-10`} />
                          </div>
                          <h2 className={`text-3xl md:text-5xl font-black mb-2 ${isPerfect ? 'celebration-title-glow text-yellow-600' : ''}`}>{isPerfect ? 'Amazing! Perfect Score!' : 'Practice Complete'}</h2>
                          {isPerfect && <p className="text-lg md:text-xl font-black text-emerald-600 mb-3">You got everything correct!</p>}
                          <p className="text-xl md:text-2xl font-bold text-gray-800 mb-2">
                              You answered <span className={isPerfect ? "text-green-600" : "text-indigo-600"}>{finalScore}</span> out of {activeWords.length} correctly.
                          </p>
                          <div className="mb-3 px-4 py-2 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-full text-sm font-black">Student: {username || 'Student'}</div>
                          {playerId && <SessionXpLine amount={sessionXp} className="mb-3" />}
                          <LearningXpToast feedback={xpFeedback} />
                          <p className="text-gray-500 mb-8 font-bold"><Clock size={16} className="inline mr-1" />{finalTime}</p>

                          {!isPerfect && (
                              <div className="w-full bg-red-50 border-2 border-red-100 rounded-3xl p-6 mb-8 text-left">
                                  <div className="flex items-center gap-2 mb-4 text-red-600">
                                      <AlertCircle size={24} />
                                      <h3 className="text-xl font-bold uppercase tracking-wide">Questions Answered Wrongly</h3>
                                  </div>
                                  <div className="space-y-4">
                                      {mistakes.map((item) => (
                                          <div key={item.word.id} className="bg-white p-4 rounded-xl border border-red-100 shadow-sm">
                                              <p className="text-sm font-bold text-gray-500 mb-2">{item.word.mandarin} {item.word.meaning ? `(${item.word.meaning})` : ''}</p>
                                              <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-6">
                                                  <div className="flex items-center gap-2">
                                                      <span className="text-xs font-bold text-gray-400 w-12">YOU:</span>
                                                      <span className="font-bold text-lg text-red-500 line-through">{item.ans || "(empty)"}</span>
                                                  </div>
                                                  <div className="flex items-center gap-2">
                                                      <span className="text-xs font-bold text-gray-400 w-12">ANS:</span>
                                                      <span className="font-bold text-lg text-green-600">{item.word.word}</span>
                                                  </div>
                                              </div>
                                          </div>
                                      ))}
                                  </div>
                              </div>
                          )}

                          {isPerfect && (
                              <div className="w-full space-y-4 text-left mb-8">
                                  {activeWords.map((word, idx) => {
                                      const ans = userAnswers[idx] || '';
                                      return (
                                          <div key={word.id} className="p-4 rounded-xl border-2 border-green-200 bg-green-50 flex justify-between items-center">
                                              <div className="flex-1 mr-4">
                                                  <p className="text-sm font-bold text-gray-500 mb-1">{word.mandarin}</p>
                                                  <span className="font-bold text-lg text-green-700">{ans}</span>
                                              </div>
                                              <CheckCircle className="text-green-500 shrink-0" size={28} />
                                          </div>
                                      );
                                  })}
                              </div>
                          )}

                          <div className="flex flex-col gap-4 w-full">
                              {!isPerfect && (
                                  <div className="bg-indigo-50 border-2 border-indigo-100 p-6 rounded-3xl mb-2">
                                      <p className="text-indigo-800 font-bold text-lg mb-4">You didn't get all correct. Try again to achieve 100%!</p>
                                      <button onClick={() => {
                                          submitted.current = false;
                                          resetSessionXp();
                                          challengeCache.current.clear();
                                          setChallengeStatus({ index: -1, wordId: '', loading: true, challenge: null });
                                          setActiveWords(shuffleArray(activeWords));
                                          setCurrentIndex(0);
                                          setUserAnswers({});
                                          setUserInput('');
                                          setTimer(0);
                                          setIsTimerRunning(true);
                                          setPhase('playing');
                                      }} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2">
                                          <RotateCw size={20} /> Try Again
                                      </button>
                                  </div>
                              )}
                              <button onClick={() => {
                                  setPhase('category');
                              }} className={`w-full py-4 bg-white border-2 border-gray-200 text-gray-700 rounded-2xl font-bold hover:bg-gray-50 transition-colors ${isPerfect ? 'shadow-md' : ''}`}>
                                  Start New Session
                              </button>
                          </div>
                      </div>
                  </div>
              );
          }

          const qWord = activeWords[currentIndex];

          return (
              <div className="flex flex-col h-full max-w-2xl mx-auto w-full relative bg-gray-50">
                  {playerId && <p role="status" className="px-3 pt-2 text-center text-xs font-bold text-indigo-500">{preparingSpellingXp ? 'Preparing verified XP…' : currentSpellingChallenge ? 'Verified XP challenge' : 'Practice only · verified XP unavailable'}</p>}
                  {showQuitConfirm && (
                      <div className="absolute inset-0 z-[60] bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-8 animate-in fade-in">
                          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
                              <AlertCircle size={32} className="text-red-500" />
                          </div>
                          <h3 className="text-3xl font-black text-gray-800 mb-2">Quit Practice?</h3>
                          <p className="text-gray-500 mb-6 text-center text-lg">Your progress will be lost. Are you sure?</p>
                          <div className="flex gap-4 w-full max-w-sm">
                              <button onClick={() => setShowQuitConfirm(false)} className="flex-1 py-4 rounded-xl border-2 border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50">Cancel</button>
                              <button onClick={() => { setShowQuitConfirm(false); setPhase('category'); }} className="flex-1 py-4 rounded-xl bg-red-500 text-white font-bold shadow-lg hover:bg-red-600">Quit</button>
                          </div>
                      </div>
                  )}
                  {showConfirmSubmit && (
                      <div className="absolute inset-0 z-50 bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-8 animate-in fade-in">
                          <h3 className="text-3xl font-black text-gray-800 mb-4">Submit Answers?</h3>
                          <div className="flex gap-4 w-full max-w-sm">
                              <button onClick={() => setShowConfirmSubmit(false)} className="flex-1 py-4 rounded-xl border-2 border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50">Cancel</button>
                              <button onClick={confirmSubmit} className="flex-1 py-4 rounded-xl bg-green-500 text-white font-bold shadow-lg hover:bg-green-600">Submit</button>
                          </div>
                      </div>
                  )}
                  
                  <div className="flex-1 overflow-y-auto p-4 md:p-8 flex flex-col min-h-0 custom-scrollbar">
                      <div className="flex justify-between items-center mb-6 text-gray-400 font-bold shrink-0 bg-white px-4 py-2 rounded-full border shadow-sm">
                          <span className="flex items-center gap-2 text-indigo-600"><Clock size={18} /> {formatTime(timer)}</span>
                          <div className="flex items-center gap-4">
                              <span>Word {currentIndex + 1} / {activeWords.length}</span>
                              <button onClick={() => setShowQuitConfirm(true)} className="flex items-center gap-1 text-red-500 hover:text-red-600 transition-colors border-l pl-3">
                                  <X size={18} /> Quit
                              </button>
                          </div>
                      </div>

                      <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100 text-center mb-6 shrink-0">
                          <span className="text-indigo-400 text-xs font-black uppercase tracking-widest block mb-4">Translate this</span>
                          <h2 className="text-4xl md:text-5xl font-black text-gray-800 mb-2">{currentSpellingChallenge?.prompt?.mandarin ?? qWord.mandarin}</h2>
                          {qWord.meaning && <p className="text-lg text-gray-500 mb-4 font-medium italic">"{currentSpellingChallenge?.prompt?.meaning ?? qWord.meaning}"</p>}
                          <button onClick={() => playAudio(qWord.mandarin, 'zh-CN')} className="text-indigo-300 hover:text-indigo-500 transition-colors mx-auto p-2 bg-indigo-50 rounded-full"><Volume2 size={24} /></button>
                      </div>

                      <div className="w-full relative shrink-0">
                          <div ref={inputDisplayRef} className="w-full min-h-[78px] p-4 text-left text-2xl md:text-3xl font-bold rounded-2xl border-4 border-indigo-500 bg-white shadow-inner flex items-center justify-start mb-2 cursor-text overflow-x-auto custom-scrollbar" onClick={() => document.getElementById('hidden-input')?.focus()}>
                              <div className="answer-display-line whitespace-nowrap">
                                  {userInput.split('').map((char, idx) => (
                                      char === ' '
                                          ? <span key={idx} className="answer-space">␣</span>
                                          : <span key={idx} className="answer-char text-gray-800">{char}</span>
                                  ))}
                                  <span className="typing-cursor"></span>
                                  {!userInput && <span className="text-gray-300 font-normal text-xl ml-2 align-middle">Type here...</span>}
                              </div>
                          </div>
                          <p className="text-center text-xs text-gray-400 font-bold mb-5">Spaces show as <span className="inline-flex items-center justify-center px-1 rounded bg-indigo-50 text-indigo-500">␣</span>. Spacing will not affect marking.</p>

                          <div className="flex gap-4 mb-4">
                              <button onClick={goToPrev} disabled={currentIndex === 0} className="flex-1 py-4 rounded-2xl font-bold text-indigo-600 bg-indigo-50 disabled:opacity-50 transition-colors hover:bg-indigo-100">Previous</button>
                              <button onClick={goToNext} disabled={preparingSpellingXp} className="flex-1 py-4 rounded-2xl font-bold text-white bg-indigo-600 shadow-md hover:bg-indigo-700 transition-all disabled:opacity-50">{currentIndex === activeWords.length - 1 ? 'Finish' : 'Next Word'}</button>
                          </div>
                      </div>
                  </div>

                  <VirtualKeyboard
                      disabled={showConfirmSubmit || showQuitConfirm || preparingSpellingXp}
                      onKeyPress={handleVirtualKeyPress}
                      onBackspace={handleVirtualBackspace}
                      onSubmit={goToNext}
                      submitText={currentIndex === activeWords.length - 1 ? 'FINISH' : 'NEXT'}
                      autoHideUI={true}
                  />
                  <input
                      id="hidden-input"
                      type="text"
                      inputMode="none"
                      readOnly
                      className="opacity-0 absolute -z-10 h-0 w-0"
                      value={userInput}
                      onChange={(e) => {
                          const val = e.target.value;
                          if (/^[a-zA-Z0-9\s\-'.!,?#%+*\/=@£&_\":;()]*$/.test(val)) setUserInput(val);
                      }}
                      autoFocus
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck="false"
                  />
              </div>
          );
        }

        function GameHubMode({ words, folders, setIsDirty, username, playerId, hubRequestVersion }) {
          const [selectedGame, setSelectedGame] = useState('hub');

          useEffect(() => {
            setSelectedGame('hub');
            if (setIsDirty) setIsDirty(false);
          }, [hubRequestVersion, setIsDirty]);

          const returnToHub = () => {
            setSelectedGame('hub');
            if (setIsDirty) setIsDirty(false);
          };

          if (selectedGame === 'quest') {
            return <VocabQuestRPG words={words} folders={folders} setIsDirty={setIsDirty} username={username} playerId={playerId} onBackToGames={returnToHub} CategorySelectionScreen={CategorySelectionScreen} WordSelectionScreen={WordSelectionScreen} />;
          }

          if (ENABLE_VOCAB_MAZE && selectedGame === 'maze') {
            return <VocabMazeMode words={words} folders={folders} setIsDirty={setIsDirty} username={username} playerId={playerId} onBackToGames={returnToHub} />;
          }

          const games = [
            {
              id: 'quest',
              icon: '🗺️',
              title: 'Vocab Quest RPG',
              description: 'Explore the map, meet characters, complete vocabulary challenges and defeat the final boss.',
              status: 'Available',
              actionLabel: 'Play',
              available: true
            },
            ...(ENABLE_VOCAB_MAZE ? [{
              id: 'maze',
              icon: '🕸️',
              title: 'Vocab Maze',
              description: 'Choose routes, escape the ghost, collect items and clear every vocabulary challenge.',
              status: 'Available',
              actionLabel: 'Play',
              available: true
            }] : []),
            {
              id: 'arena',
              icon: '⚔️',
              title: 'Arena Battle',
              description: 'Team vs Team classroom vocabulary competition.',
              status: 'Coming Soon',
              actionLabel: 'Coming Soon',
              available: false
            }
          ];

          return (
            <section className="min-h-full bg-gray-50 p-5 sm:p-6 lg:p-8 pb-safe">
              <div className="mx-auto max-w-6xl">
                <div className="mb-7 rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm sm:p-8">
                  <div className="flex items-start gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-3xl" aria-hidden="true">🎮</div>
                    <div>
                      <h2 className="text-3xl font-black text-gray-800 sm:text-4xl">Vocab Games</h2>
                      <p className="mt-2 max-w-2xl font-medium leading-relaxed text-gray-500">Choose a game and practise your vocabulary in a different way.</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {games.map(game => (
                    <article key={game.id} className={`flex min-h-[300px] flex-col rounded-3xl border bg-white p-6 shadow-sm transition-all ${game.available ? 'border-indigo-100 hover:-translate-y-1 hover:border-indigo-300 hover:shadow-md' : 'border-gray-100'}`}>
                      <div className="flex items-start justify-between gap-4">
                        <span className="text-5xl leading-none" aria-hidden="true">{game.icon}</span>
                        <span className={`rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide ${game.available ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{game.status}</span>
                      </div>
                      <h3 className="mt-6 text-2xl font-black text-gray-800">{game.title}</h3>
                      <p className="mt-3 flex-1 leading-relaxed text-gray-500">{game.description}</p>
                      <button
                        type="button"
                        onClick={game.available ? () => setSelectedGame(game.id) : undefined}
                        disabled={!game.available}
                        className={`mt-6 min-h-12 w-full rounded-xl px-4 py-3 font-black uppercase tracking-wide transition-colors ${game.available ? 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200' : 'cursor-not-allowed bg-gray-100 text-gray-400'}`}
                      >
                        {game.actionLabel}
                      </button>
                    </article>
                  ))}
                </div>
              </div>
            </section>
          );
        }

        function AdventureMode({ words, folders, setIsDirty, username, onBackToGames }) {
          const [phase, setPhase] = useState('map');
          const [currentFolderId, setCurrentFolderId] = useState(null);
          const [selectedSession, setSelectedSession] = useState(null);
          const [run, setRun] = useState(null);
          const [challenge, setChallenge] = useState(null);
          const [pauseMenu, setPauseMenu] = useState(false);
          const [spellingInput, setSpellingInput] = useState('');
          const [adventureProgress, setAdventureProgress] = useState(() => {
            try {
              const saved = localStorage.getItem('en_vocab_adventure_progress');
              const parsed = saved ? JSON.parse(saved) : {};
              return parsed && typeof parsed === 'object' ? parsed : {};
            } catch (error) {
              console.warn('Unable to read adventure progress.', error);
              return {};
            }
          });
          const [wordProgress, setWordProgress] = useState(() => {
            try {
              const saved = localStorage.getItem('en_vocab_word_progress');
              const parsed = saved ? JSON.parse(saved) : {};
              return parsed && typeof parsed === 'object' ? parsed : {};
            } catch (error) {
              console.warn('Unable to read vocabulary progress.', error);
              return {};
            }
          });
          const keysRef = useRef({});
          const spellingInputRef = useRef(null);

          useEffect(() => {
            if (setIsDirty) setIsDirty(phase === 'playing');
            return () => {
              if (setIsDirty) setIsDirty(false);
            };
          }, [phase, setIsDirty]);

          useEffect(() => {
            try { localStorage.setItem('en_vocab_adventure_progress', JSON.stringify(adventureProgress)); } catch (error) { console.warn('Unable to save adventure progress.', error); }
          }, [adventureProgress]);

          useEffect(() => {
            try { localStorage.setItem('en_vocab_word_progress', JSON.stringify(wordProgress)); } catch (error) { console.warn('Unable to save vocabulary progress.', error); }
          }, [wordProgress]);

          const folderById = useMemo(() => new Map(folders.map(folder => [folder.id, folder])), [folders]);
          const currentFolder = currentFolderId ? folderById.get(currentFolderId) : null;
          const rootFolders = useMemo(() => folders.filter(folder => !folder.parentId), [folders]);
          const childFolders = useMemo(() => folders.filter(folder => (folder.parentId || null) === (currentFolderId || null)), [folders, currentFolderId]);
          const breadcrumb = useMemo(() => {
            const path = [];
            let cursor = currentFolder;
            const seen = new Set();
            while (cursor && !seen.has(cursor.id)) {
              seen.add(cursor.id);
              path.unshift(cursor);
              cursor = cursor.parentId ? folderById.get(cursor.parentId) : null;
            }
            return path;
          }, [currentFolder, folderById]);

          const sessionsForCurrentFolder = useMemo(() => currentFolderId ? buildAdventureSessions(currentFolderId, words, folders) : [], [currentFolderId, words, folders]);

          const getSubtreeWordCount = (folderId) => getAdventureWordsForFolder(folderId, words, folders).length;
          const getStageProgress = (folderId, chunkIndex = 0) => adventureProgress[getAdventureStageKey(folderId, chunkIndex)] || null;

          const buildEncounterPlan = (sessionWords) => {
            const usable = sessionWords.filter(word => word.word && word.mandarin);
            const normal = usable.length >= 12
              ? ['enemy', 'mystery', 'enemy', 'treasure', 'enemy', 'npc', 'enemy', 'mystery', 'treasure', 'door', 'enemy', 'checkpoint', 'enemy', 'mystery', 'treasure']
              : usable.length >= 6
                ? ['enemy', 'mystery', 'treasure', 'enemy', 'npc', 'door', 'checkpoint']
                : ['enemy', 'mystery', 'treasure', 'checkpoint'];
            const encounters = normal.map((type, index) => ({
              id: `enc-${index}`,
              type,
              x: 180 + index * 170,
              wordIndex: index % Math.max(1, usable.length),
              cleared: false
            }));
            encounters.push({
              id: 'boss',
              type: 'boss',
              x: 220 + encounters.length * 170,
              wordIndex: 0,
              cleared: false
            });
            return encounters;
          };

          const startSession = (session) => {
            const stageWords = session.words.filter(word => word.word && word.mandarin);
            if (!stageWords.length) return;
            const plan = buildEncounterPlan(stageWords);
            const stageKey = getAdventureStageKey(session.folderId, session.chunkIndex);
            const saved = adventureProgress[stageKey];
            setSelectedSession(session);
            setRun({
              stageKey,
              folderId: session.folderId,
              chunkIndex: session.chunkIndex,
              title: `${folderById.get(session.folderId)?.name || 'Adventure'} - ${session.title}`,
              words: stageWords,
              plan,
              playerX: saved?.checkpointX || 20,
              currentEncounterIndex: Math.max(0, saved?.checkpointEncounterIndex || 0),
              answeredCount: 0,
              correctCount: 0,
              wrongCount: 0,
              xp: 0,
              combo: 0,
              bestCombo: 0,
              defeatedEnemies: 0,
              openedChests: 0,
              mistakes: [],
              needsReview: [],
              answeredWordIds: [],
              bossHp: Math.min(10, Math.max(8, stageWords.length)),
              bossAttempts: 0,
              doorProgress: 0,
              checkpointIndex: saved?.checkpointEncounterIndex || 0
            });
            setChallenge(null);
            setPauseMenu(false);
            setPhase('playing');
          };

          const getRetryCandidate = (currentRun, encounterIndex) => {
            return currentRun.mistakes.find(item =>
              !item.recovered &&
              item.retryCount < 2 &&
              encounterIndex - item.wrongAtEncounter >= ADVENTURE_MIN_RETRY_SPACING
            );
          };

          const chooseAdventureWord = (currentRun, encounter, mode = 'normal') => {
            if (!currentRun?.words?.length) return null;
            const retry = mode !== 'boss' ? getRetryCandidate(currentRun, currentRun.currentEncounterIndex) : null;
            if (retry) return currentRun.words.find(word => word.id === retry.wordId) || currentRun.words[0];
            if (mode === 'boss') {
              const wrongIds = currentRun.mistakes.filter(item => !item.recovered).map(item => item.wordId);
              const weakIds = currentRun.words
                .filter(word => ['LEARNING', 'NEW'].includes(wordProgress[word.id]?.masteryLevel || 'NEW'))
                .map(word => word.id);
              const priorityIds = [...wrongIds, ...weakIds, ...currentRun.words.map(word => word.id)];
              const chosenId = priorityIds[(currentRun.bossAttempts || 0) % priorityIds.length];
              return currentRun.words.find(word => word.id === chosenId) || currentRun.words[0];
            }
            const index = (encounter?.wordIndex || 0) % currentRun.words.length;
            return currentRun.words[index];
          };

          const makeQuestionForEncounter = (currentRun, encounter, modeOverride = null) => {
            const type = modeOverride || encounter.type;
            const target = chooseAdventureWord(currentRun, encounter, type === 'boss' ? 'boss' : 'normal');
            if (!target) return null;
            if (type === 'treasure') return makeSpellingQuestion({ target, title: 'Knowledge Chest' });
            if (type === 'npc') return makeContextQuestion({ target, words: currentRun.words, title: 'Guide Encounter' });
            if (type === 'mystery') return makeChoiceQuestion({ target, words: currentRun.words, type: 'recognition', title: 'Vocab Crystal' });
            if (type === 'door') return makeChoiceQuestion({ target, words: currentRun.words, type: 'recognition', title: 'Word Gate' });
            if (type === 'checkpoint') return makeChoiceQuestion({ target, words: currentRun.words, type: 'recognition', title: 'Review Beacon' });
            if (type === 'boss') {
              const mastery = wordProgress[target.id]?.masteryLevel || 'NEW';
              const qType = mastery === 'NEAR_MASTERY' ? 'meaning' : mastery === 'FAMILIAR' ? 'reverse' : 'recognition';
              return makeChoiceQuestion({ target, words: currentRun.words, type: qType, title: 'Word Guardian' });
            }
            return makeChoiceQuestion({ target, words: currentRun.words, type: 'recognition', title: 'Enemy Encounter' });
          };

          const openEncounter = (encounter) => {
            if (!run || challenge || encounter?.cleared) return;
            const question = makeQuestionForEncounter(run, encounter);
            if (!question) return;
            setSpellingInput('');
            setChallenge({
              encounterId: encounter.id,
              encounterType: encounter.type,
              question,
              feedback: null,
              sequenceCorrect: 0,
              sequenceTarget: encounter.type === 'door' ? 3 : encounter.type === 'checkpoint' ? Math.min(5, Math.max(3, run.words.length)) : 1
            });
          };

          useEffect(() => {
            const down = (event) => {
              if (phase !== 'playing') return;
              const key = event.key.toLowerCase();
              if (['arrowleft', 'arrowright', ' ', 'arrowup'].includes(event.key) || ['a', 'd', 'w'].includes(key)) event.preventDefault();
              keysRef.current[key] = true;
              if (event.key === 'Escape') setPauseMenu(value => !value);
              if (challenge?.question?.kind === 'choice' && !challenge.feedback) {
                const labels = ['1', '2', '3', '4', 'a', 'b', 'c', 'd'];
                const index = labels.indexOf(key);
                if (index >= 0 && index < challenge.question.options.length) handleAdventureChoice(challenge.question.options[index]);
              }
            };
            const up = (event) => { keysRef.current[event.key.toLowerCase()] = false; };
            window.addEventListener('keydown', down);
            window.addEventListener('keyup', up);
            return () => {
              window.removeEventListener('keydown', down);
              window.removeEventListener('keyup', up);
            };
          }, [phase, challenge, run]);

          useEffect(() => {
            if (challenge?.question?.kind === 'spelling' && spellingInputRef.current) {
              setTimeout(() => spellingInputRef.current?.focus(), 50);
            }
          }, [challenge?.question?.kind, challenge?.question?.target?.id]);

          useEffect(() => {
            if (phase !== 'playing' || !run || challenge || pauseMenu) return;
            const timer = setInterval(() => {
              setRun(current => {
                if (!current || challenge || pauseMenu) return current;
                const movingLeft = keysRef.current.arrowleft || keysRef.current.a;
                const movingRight = keysRef.current.arrowright || keysRef.current.d;
                const jump = keysRef.current[' '] || keysRef.current.arrowup || keysRef.current.w;
                const speed = movingRight ? 18 : movingLeft ? -13 : 4;
                const maxX = current.plan[current.plan.length - 1]?.x || 1400;
                const nextX = Math.max(0, Math.min(maxX + 80, current.playerX + speed));
                const next = { ...current, playerX: nextX, jumping: Boolean(jump) };
                const encounter = next.plan[next.currentEncounterIndex];
                if (encounter && !encounter.cleared && nextX >= encounter.x - 42) {
                  setTimeout(() => openEncounter(encounter), 0);
                }
                return next;
              });
            }, 70);
            return () => clearInterval(timer);
          }, [phase, run, challenge, pauseMenu]);

          const recordAdventureAnswer = (correct, question) => {
            setWordProgress(current => updateVocabularyProgress(current, question.target, correct, question.type || question.kind));
            setRun(current => {
              if (!current) return current;
              const nextMistakes = [...current.mistakes];
              let recovered = false;
              if (correct) {
                const retryIndex = nextMistakes.findIndex(item => item.wordId === question.target.id && !item.recovered && current.currentEncounterIndex - item.wrongAtEncounter >= ADVENTURE_MIN_RETRY_SPACING);
                if (retryIndex >= 0) {
                  nextMistakes[retryIndex] = { ...nextMistakes[retryIndex], recovered: true };
                  recovered = true;
                }
              } else {
                nextMistakes.push({
                  wordId: question.target.id,
                  wrongAtEncounter: current.currentEncounterIndex,
                  retryEligibleAfter: current.currentEncounterIndex + ADVENTURE_MIN_RETRY_SPACING,
                  retryCount: nextMistakes.filter(item => item.wordId === question.target.id).length,
                  recovered: false
                });
              }
              const combo = correct ? current.combo + 1 : 0;
              const xpGain = correct ? 10 + Math.floor(combo / 3) * 3 : 0;
              return {
                ...current,
                answeredCount: current.answeredCount + 1,
                correctCount: current.correctCount + (correct ? 1 : 0),
                wrongCount: current.wrongCount + (correct ? 0 : 1),
                combo,
                bestCombo: Math.max(current.bestCombo, combo),
                xp: current.xp + xpGain,
                mistakes: nextMistakes,
                needsReview: correct && recovered ? current.needsReview.filter(id => id !== question.target.id) : [...new Set([...current.needsReview, ...(correct ? [] : [question.target.id])])],
                answeredWordIds: [...current.answeredWordIds, question.target.id],
                lastRecovered: recovered
              };
            });
            return correct;
          };

          const handleAdventureChoice = (option) => {
            if (!challenge || challenge.feedback) return;
            const correct = Boolean(option?.correct);
            const isRecovered = correct && run?.mistakes?.some(item =>
              item.wordId === challenge.question.target.id &&
              !item.recovered &&
              run.currentEncounterIndex - item.wrongAtEncounter >= ADVENTURE_MIN_RETRY_SPACING
            );
            recordAdventureAnswer(correct, challenge.question);
            playSoundEffect(correct ? 'correct' : 'wrong');
            setChallenge(current => ({
              ...current,
              feedback: {
                correct,
                chosenId: option?.id,
                title: correct ? (isRecovered ? 'Recovered!' : 'Nice!') : 'Not quite.',
                message: correct ? '+10 XP' : `${current.question.target.word} - ${current.question.target.meaning || 'Meaning not provided'} - ${current.question.target.mandarin}`
              }
            }));
          };

          const handleSpellingSubmit = () => {
            if (!challenge || challenge.feedback) return;
            const correct = normalizeAnswer(spellingInput) === normalizeAnswer(challenge.question.target.word);
            const isRecovered = correct && run?.mistakes?.some(item =>
              item.wordId === challenge.question.target.id &&
              !item.recovered &&
              run.currentEncounterIndex - item.wrongAtEncounter >= ADVENTURE_MIN_RETRY_SPACING
            );
            recordAdventureAnswer(correct, challenge.question);
            playSoundEffect(correct ? 'correct' : 'wrong');
            setChallenge(current => ({
              ...current,
              feedback: {
                correct,
                chosen: spellingInput,
                title: correct ? (isRecovered ? 'Recovered!' : 'Chest Opened!') : 'Not quite.',
                message: correct ? '+10 XP' : `${current.question.target.word} - ${current.question.target.meaning || 'Meaning not provided'} - ${current.question.target.mandarin}`
              }
            }));
          };

          const finishEncounter = () => {
            if (!run || !challenge) return;
            const encounter = run.plan[run.currentEncounterIndex];
            const correct = Boolean(challenge.feedback?.correct);
            const nextSequenceCorrect = challenge.sequenceCorrect + (correct ? 1 : 0);
            const needsAnotherDoorQuestion = challenge.encounterType === 'door' && nextSequenceCorrect < challenge.sequenceTarget;
            const needsAnotherCheckpointQuestion = challenge.encounterType === 'checkpoint' && nextSequenceCorrect < challenge.sequenceTarget;
            const bossHpAfter = challenge.encounterType === 'boss' && correct ? Math.max(0, run.bossHp - 1) : run.bossHp;
            const bossContinues = challenge.encounterType === 'boss' && bossHpAfter > 0 && (run.bossAttempts < 18 || correct);

            if (needsAnotherDoorQuestion || needsAnotherCheckpointQuestion || bossContinues) {
              const nextRun = {
                ...run,
                doorProgress: challenge.encounterType === 'door' ? nextSequenceCorrect : run.doorProgress,
                bossHp: bossHpAfter,
                bossAttempts: challenge.encounterType === 'boss' ? run.bossAttempts + 1 : run.bossAttempts
              };
              const nextQuestion = makeQuestionForEncounter(nextRun, encounter, challenge.encounterType);
              setRun(nextRun);
              setSpellingInput('');
              setChallenge({
                ...challenge,
                question: nextQuestion,
                feedback: null,
                sequenceCorrect: nextSequenceCorrect
              });
              return;
            }

            const nextPlan = run.plan.map(item => item.id === encounter.id ? { ...item, cleared: true } : item);
            const nextIndex = Math.min(run.currentEncounterIndex + 1, nextPlan.length);
            const isBoss = challenge.encounterType === 'boss';
            const checkpointX = challenge.encounterType === 'checkpoint' ? encounter.x : run.checkpointX;
            const nextRun = {
              ...run,
              plan: nextPlan,
              currentEncounterIndex: nextIndex,
              playerX: Math.min((encounter?.x || run.playerX) + 60, nextPlan[nextPlan.length - 1]?.x || run.playerX),
              defeatedEnemies: run.defeatedEnemies + (challenge.encounterType === 'enemy' ? 1 : 0),
              openedChests: run.openedChests + (challenge.encounterType === 'treasure' ? 1 : 0),
              doorProgress: challenge.encounterType === 'door' ? 0 : run.doorProgress,
              checkpointX: checkpointX || run.checkpointX,
              checkpointIndex: challenge.encounterType === 'checkpoint' ? nextIndex : run.checkpointIndex,
              bossHp: isBoss ? 0 : run.bossHp
            };
            setChallenge(null);
            setRun(nextRun);

            if (challenge.encounterType === 'checkpoint') {
              setAdventureProgress(current => ({
                ...current,
                [run.stageKey]: {
                  ...(current[run.stageKey] || {}),
                  checkpointX: nextRun.playerX,
                  checkpointEncounterIndex: nextIndex,
                  updatedAt: new Date().toISOString()
                }
              }));
            }

            if (isBoss || nextIndex >= nextPlan.length) {
              completeStage(nextRun);
            }
          };

          const completeStage = (finishedRun) => {
            const accuracy = finishedRun.answeredCount ? Math.round((finishedRun.correctCount / finishedRun.answeredCount) * 100) : 0;
            const stars = 1 + (accuracy >= 80 ? 1 : 0) + (finishedRun.bossHp === 0 && finishedRun.correctCount >= Math.max(1, finishedRun.wrongCount) ? 1 : 0);
            const previous = adventureProgress[finishedRun.stageKey] || {};
            setAdventureProgress(current => ({
              ...current,
              [finishedRun.stageKey]: {
                ...previous,
                completed: true,
                bestAccuracy: Math.max(previous.bestAccuracy || 0, accuracy),
                bestCombo: Math.max(previous.bestCombo || 0, finishedRun.bestCombo),
                bestXp: Math.max(previous.bestXp || 0, finishedRun.xp),
                stars: Math.max(previous.stars || 0, stars),
                lastCompletedAt: new Date().toISOString(),
                checkpointX: 0,
                checkpointEncounterIndex: 0
              }
            }));
            setRun({ ...finishedRun, accuracy, stars });
            setPhase('result');
          };

          const restartStage = () => {
            if (selectedSession) startSession(selectedSession);
          };

          const exitAdventure = () => {
            setPhase('map');
            setRun(null);
            setChallenge(null);
            setPauseMenu(false);
          };

          const getEncounterVisual = (type) => ({
            enemy: { label: 'Word Wisp', icon: '◆', color: 'bg-rose-500', border: 'border-rose-200' },
            mystery: { label: 'Vocab Crystal', icon: '✦', color: 'bg-cyan-500', border: 'border-cyan-200' },
            treasure: { label: 'Knowledge Chest', icon: '▣', color: 'bg-amber-500', border: 'border-amber-200' },
            npc: { label: 'Guide', icon: '◇', color: 'bg-emerald-500', border: 'border-emerald-200' },
            door: { label: 'Word Gate', icon: '▥', color: 'bg-slate-600', border: 'border-slate-200' },
            checkpoint: { label: 'Review Beacon', icon: '⌁', color: 'bg-indigo-500', border: 'border-indigo-200' },
            boss: { label: 'Word Guardian', icon: '✹', color: 'bg-purple-600', border: 'border-purple-200' }
          }[type] || { label: 'Encounter', icon: '•', color: 'bg-indigo-500', border: 'border-indigo-200' });

          if (!words.length) {
            return (
              <div className="h-full flex items-center justify-center p-8 text-center">
                <div className="max-w-md bg-white rounded-3xl border border-gray-100 shadow-xl p-8">
                  <Zap size={48} className="mx-auto text-indigo-500 mb-4" />
                  <h2 className="text-3xl font-black text-gray-800 mb-2">Vocab Adventure</h2>
                  <p className="text-gray-500 font-bold">Add vocabulary first, then return here to explore a stage.</p>
                  {onBackToGames && <button type="button" onClick={onBackToGames} className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 font-black text-white shadow-sm hover:bg-indigo-700">← Back to Games</button>}
                </div>
              </div>
            );
          }

          if (phase === 'result' && run) {
            const reviewWords = run.needsReview.map(id => run.words.find(word => word.id === id)).filter(Boolean);
            return (
              <div className="h-full overflow-y-auto bg-gray-50 p-6">
                <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-gray-100 shadow-xl p-6 md:p-8">
                  <div className="text-center mb-8">
                    <Award size={64} className="mx-auto text-yellow-500 mb-4" />
                    <h2 className="text-4xl font-black text-gray-800">Stage Cleared</h2>
                    <p className="text-indigo-600 font-black mt-2">{run.title}</p>
                    {run.accuracy >= 95 && <p className="mt-3 text-emerald-600 font-black">Perfect Adventure</p>}
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
                    <div className="bg-indigo-50 rounded-2xl p-4 text-center"><p className="text-2xl font-black text-indigo-700">{run.accuracy}%</p><p className="text-xs font-bold text-indigo-400">Accuracy</p></div>
                    <div className="bg-emerald-50 rounded-2xl p-4 text-center"><p className="text-2xl font-black text-emerald-700">{run.bestCombo}</p><p className="text-xs font-bold text-emerald-400">Best Combo</p></div>
                    <div className="bg-amber-50 rounded-2xl p-4 text-center"><p className="text-2xl font-black text-amber-700">{run.xp}</p><p className="text-xs font-bold text-amber-400">XP</p></div>
                    <div className="bg-purple-50 rounded-2xl p-4 text-center"><p className="text-2xl font-black text-purple-700">{'★'.repeat(run.stars)}{'☆'.repeat(3 - run.stars)}</p><p className="text-xs font-bold text-purple-400">Stage Rating</p></div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                    <div className="rounded-2xl border border-gray-100 p-4">
                      <h3 className="font-black text-gray-800 mb-3">Adventure Stats</h3>
                      <p className="text-sm text-gray-500 font-bold">Enemies defeated: {run.defeatedEnemies}</p>
                      <p className="text-sm text-gray-500 font-bold">Treasure chests opened: {run.openedChests}</p>
                      <p className="text-sm text-gray-500 font-bold">Questions answered: {run.answeredCount}</p>
                    </div>
                    <div className="rounded-2xl border border-gray-100 p-4">
                      <h3 className="font-black text-gray-800 mb-3">Needs Review</h3>
                      {reviewWords.length ? reviewWords.slice(0, 8).map(word => <p key={word.id} className="text-sm text-red-500 font-bold">{word.word} - {word.mandarin}</p>) : <p className="text-sm text-emerald-600 font-bold">No unresolved difficult words.</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 justify-center">
                    {reviewWords.length > 0 && <button onClick={() => startSession({ ...selectedSession, words: reviewWords, title: 'Difficult Words Review', chunkIndex: selectedSession?.chunkIndex || 0 })} className="px-5 py-3 rounded-xl bg-red-50 text-red-600 font-black border border-red-100 hover:bg-red-100">Review Difficult Words</button>}
                    <button onClick={restartStage} className="px-5 py-3 rounded-xl bg-indigo-50 text-indigo-600 font-black border border-indigo-100 hover:bg-indigo-100">Restart Stage</button>
                    <button onClick={exitAdventure} className="px-5 py-3 rounded-xl bg-indigo-600 text-white font-black shadow-lg hover:bg-indigo-700">Back to Map</button>
                    {onBackToGames && <button type="button" onClick={onBackToGames} className="px-5 py-3 rounded-xl bg-gray-100 text-gray-600 font-black hover:bg-gray-200">← Back to Games</button>}
                  </div>
                </div>
              </div>
            );
          }

          if (phase === 'playing' && run) {
            const worldWidth = Math.max(1300, (run.plan.length + 2) * 180);
            const cameraX = Math.max(0, Math.min(run.playerX - 180, worldWidth - 760));
            const progress = Math.min(100, Math.round((run.currentEncounterIndex / Math.max(1, run.plan.length)) * 100));
            return (
              <div className="h-full bg-sky-50 overflow-hidden relative">
                <div className="absolute top-0 left-0 right-0 z-20 p-3 md:p-4">
                  <div className="bg-white/90 backdrop-blur border border-white rounded-2xl shadow-sm p-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-black text-gray-800">{folderById.get(run.folderId)?.name || 'Adventure'}</p>
                      <p className="text-xs text-gray-400 font-bold">{run.title}</p>
                    </div>
                    <div className="flex-1 min-w-[160px] max-w-xs">
                      <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-sm font-black">
                      <span className="text-amber-600">XP {run.xp}</span>
                      <span className="text-emerald-600">x{Math.max(1, run.combo)}</span>
                      <button onClick={() => setPauseMenu(true)} className="px-3 py-2 bg-gray-100 text-gray-600 rounded-xl hover:bg-gray-200">Pause</button>
                    </div>
                  </div>
                </div>

                <div className="absolute inset-x-0 bottom-0 h-[360px] overflow-hidden">
                  <div className="absolute bottom-0 h-full transition-transform duration-100" style={{ width: worldWidth, transform: `translateX(-${cameraX}px)` }}>
                    <div className="absolute bottom-0 left-0 right-0 h-24 bg-emerald-200 border-t-4 border-emerald-300" />
                    <div className="absolute bottom-24 left-0 right-0 h-2 bg-emerald-500/30" />
                    {run.plan.map((encounter) => {
                      const visual = getEncounterVisual(encounter.type);
                      return (
                        <div key={encounter.id} className="absolute bottom-28 flex flex-col items-center" style={{ left: encounter.x }}>
                          <div className={`w-14 h-14 rounded-2xl ${encounter.cleared ? 'bg-gray-200 text-gray-400' : `${visual.color} text-white`} border-4 ${visual.border} shadow-lg flex items-center justify-center text-2xl font-black`}>
                            {encounter.cleared ? '✓' : visual.icon}
                          </div>
                          <span className="mt-2 text-[11px] font-black text-gray-500 bg-white/80 rounded-full px-2 py-1 whitespace-nowrap">{visual.label}</span>
                        </div>
                      );
                    })}
                    <div className="absolute bottom-28 transition-all duration-100" style={{ left: run.playerX, transform: run.jumping ? 'translateY(-46px)' : 'translateY(0)' }}>
                      <div className="w-12 h-14 rounded-t-3xl rounded-b-xl bg-indigo-600 border-4 border-indigo-200 shadow-xl relative">
                        <div className="absolute top-3 left-2 w-2 h-2 bg-white rounded-full" />
                        <div className="absolute top-3 right-2 w-2 h-2 bg-white rounded-full" />
                        <div className="absolute -top-4 left-3 right-3 h-5 bg-amber-300 rounded-t-xl border-2 border-amber-100" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex gap-2 md:hidden">
                  <button onTouchStart={() => { keysRef.current.a = true; }} onTouchEnd={() => { keysRef.current.a = false; }} className="w-14 h-12 rounded-2xl bg-white/90 shadow font-black text-indigo-600">◀</button>
                  <button onTouchStart={() => { keysRef.current.d = true; }} onTouchEnd={() => { keysRef.current.d = false; }} className="w-14 h-12 rounded-2xl bg-white/90 shadow font-black text-indigo-600">▶</button>
                  <button onTouchStart={() => { keysRef.current.w = true; }} onTouchEnd={() => { keysRef.current.w = false; }} className="w-20 h-12 rounded-2xl bg-white/90 shadow font-black text-indigo-600">JUMP</button>
                </div>

                <div className="absolute bottom-4 left-4 z-20 hidden md:block text-xs text-gray-500 font-bold bg-white/80 rounded-xl px-3 py-2">← / A move · → / D move · Space / W jump · 1-4 answer · Esc pause</div>

                {(pauseMenu || challenge) && <div className="absolute inset-0 z-40 bg-slate-900/35 backdrop-blur-sm" />}
                {pauseMenu && (
                  <div className="absolute inset-0 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl p-6 shadow-2xl border border-gray-100 w-full max-w-sm text-center">
                      <h3 className="text-2xl font-black text-gray-800 mb-4">Paused</h3>
                      <div className="space-y-3">
                        <button onClick={() => setPauseMenu(false)} className="w-full py-3 rounded-xl bg-indigo-600 text-white font-black">Resume</button>
                        <button onClick={restartStage} className="w-full py-3 rounded-xl bg-indigo-50 text-indigo-600 font-black border border-indigo-100">Restart Stage</button>
                        <button onClick={exitAdventure} className="w-full py-3 rounded-xl bg-gray-100 text-gray-600 font-black">Exit Adventure</button>
                        {onBackToGames && <button type="button" onClick={onBackToGames} className="w-full py-3 rounded-xl bg-gray-100 text-gray-600 font-black">← Back to Games</button>}
                      </div>
                    </div>
                  </div>
                )}
                {challenge && (
                  <div className="absolute inset-0 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl p-5 md:p-7 shadow-2xl border border-gray-100 w-full max-w-xl">
                      <div className="flex justify-between items-start gap-3 mb-4">
                        <div>
                          <p className="text-xs uppercase tracking-widest font-black text-indigo-400">{challenge.question.title}</p>
                          <h3 className="text-2xl font-black text-gray-800">{challenge.question.instruction}</h3>
                          {challenge.encounterType === 'door' && <p className="text-sm text-slate-500 font-black mt-1">Unlock seals: {challenge.sequenceCorrect} / {challenge.sequenceTarget}</p>}
                          {challenge.encounterType === 'checkpoint' && <p className="text-sm text-indigo-500 font-black mt-1">Mini review: {challenge.sequenceCorrect} / {challenge.sequenceTarget}</p>}
                          {challenge.encounterType === 'boss' && <p className="text-sm text-purple-600 font-black mt-1">Word Guardian HP: {run.bossHp} / {Math.min(10, Math.max(8, run.words.length))}</p>}
                        </div>
                        <button onClick={() => playAudio(challenge.question.target.word, 'en-US')} className="p-3 bg-indigo-50 text-indigo-500 rounded-xl hover:bg-indigo-100"><Volume2 size={22} /></button>
                      </div>
                      <div className="rounded-2xl bg-gray-50 p-5 mb-4 text-center">
                        <p className="text-3xl font-black text-gray-900 break-words">{challenge.question.prompt}</p>
                      </div>
                      {challenge.question.kind === 'choice' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {challenge.question.options.map((option, index) => {
                            let style = 'bg-white border-gray-100 text-gray-700 hover:border-indigo-300 hover:bg-indigo-50';
                            if (challenge.feedback) {
                              style = option.correct ? 'bg-emerald-500 border-emerald-500 text-white' : option.id === challenge.feedback.chosenId ? 'bg-red-500 border-red-500 text-white' : 'bg-gray-50 border-transparent text-gray-400';
                            }
                            return (
                              <button key={`${option.id}-${option.label}`} disabled={Boolean(challenge.feedback)} onClick={() => handleAdventureChoice(option)} className={`p-4 min-h-[96px] rounded-2xl border-2 text-left font-black transition-colors ${style}`}>
                                <div className="flex items-start gap-3">
                                  <span className="text-indigo-300 shrink-0">{index + 1}.</span>
                                  {option.displayKind === 'bilingualMeaning' ? (
                                    <span className="min-w-0">
                                      {option.mandarin && <span className="block text-base leading-snug break-words">{option.mandarin}</span>}
                                      {option.meaning && <span className={`block text-sm leading-relaxed break-words ${challenge.feedback && (option.correct || option.id === challenge.feedback.chosenId) ? 'text-white/90' : challenge.feedback ? 'text-gray-400' : 'text-gray-500'}`}>{option.meaning}</span>}
                                    </span>
                                  ) : (
                                    <span className="break-words">{option.label}</span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <input
                            ref={spellingInputRef}
                            value={spellingInput}
                            onChange={(e) => setSpellingInput(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleSpellingSubmit(); }}
                            disabled={Boolean(challenge.feedback)}
                            className="w-full p-4 bg-gray-50 rounded-2xl border-2 border-gray-100 focus:border-indigo-500 outline-none text-xl font-black text-gray-800"
                            placeholder="Type the English word"
                          />
                          <button onClick={handleSpellingSubmit} disabled={Boolean(challenge.feedback) || !spellingInput.trim()} className="w-full py-3 bg-indigo-600 text-white rounded-xl font-black disabled:opacity-40">Submit</button>
                        </div>
                      )}
                      {challenge.feedback && (
                        <div className={`mt-4 p-4 rounded-2xl border ${challenge.feedback.correct ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-red-50 border-red-100 text-red-700'}`}>
                          <p className="font-black">{challenge.feedback.title}</p>
                          <p className="text-sm font-bold mt-1">{challenge.feedback.message}</p>
                          {!challenge.feedback.correct && <p className="text-sm mt-2 text-gray-600 font-bold">{challenge.question.target.meaning || 'No meaning'} · {challenge.question.target.mandarin}</p>}
                          <button onClick={finishEncounter} className="mt-3 px-5 py-2 rounded-xl bg-white font-black border border-current">Continue</button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          }

          return (
            <div className="h-full flex flex-col bg-gray-50 overflow-hidden">
              <div className="p-6 bg-white border-b border-gray-100 shrink-0">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-3xl font-black text-gray-800">Vocab Adventure</h2>
                      <span className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-black">NEW</span>
                      {onBackToGames && <button type="button" onClick={onBackToGames} className="rounded-xl bg-gray-100 px-3 py-2 text-sm font-black text-gray-600 hover:bg-indigo-50 hover:text-indigo-600">← Back to Games</button>}
                    </div>
                    <p className="text-gray-500 font-bold mt-1">Choose an Adventure from your existing folder tree.</p>
                  </div>
                  {currentFolderId && <button onClick={() => setCurrentFolderId(currentFolder?.parentId || null)} className="px-4 py-3 rounded-xl bg-gray-100 text-gray-600 font-black hover:bg-indigo-50 hover:text-indigo-600 flex items-center gap-2"><ChevronLeft size={18} /> Back</button>}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-4 text-sm font-bold">
                  <button onClick={() => setCurrentFolderId(null)} className={`px-3 py-2 rounded-xl ${!currentFolderId ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-600 border border-indigo-100'}`}>Adventures</button>
                  {breadcrumb.map(folder => (
                    <React.Fragment key={folder.id}>
                      <span className="text-gray-300">›</span>
                      <button onClick={() => setCurrentFolderId(folder.id)} className="px-3 py-2 rounded-xl bg-white text-indigo-600 border border-indigo-100 hover:bg-indigo-50">{folder.name}</button>
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 custom-scrollbar pb-safe">
                {!currentFolderId ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {rootFolders.map(folder => {
                      const count = getSubtreeWordCount(folder.id);
                      return (
                        <button key={folder.id} onClick={() => setCurrentFolderId(folder.id)} className="text-left bg-white rounded-3xl border border-gray-100 p-6 shadow-sm hover:border-indigo-300 hover:shadow-md transition-all">
                          <Folder size={34} className="text-indigo-500 mb-4" />
                          <h3 className="text-xl font-black text-gray-800">{folder.name}</h3>
                          <p className="text-sm text-gray-400 font-bold mt-1">{count} words</p>
                          <p className="text-xs text-indigo-500 font-black mt-4">Open Adventure <ChevronRight size={14} className="inline" /></p>
                        </button>
                      );
                    })}
                    {!rootFolders.length && <div className="col-span-full text-center text-gray-400 font-bold py-12">No folders yet. Add vocabulary or import a folder backup first.</div>}
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div>
                      <h3 className="text-xl font-black text-gray-800 mb-3">Explore Folder</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {childFolders.map(folder => (
                          <button key={folder.id} onClick={() => setCurrentFolderId(folder.id)} className="text-left bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:border-indigo-300 transition-all">
                            <Folder size={26} className="text-indigo-400 mb-3" />
                            <h4 className="font-black text-gray-800">{folder.name}</h4>
                            <p className="text-sm text-gray-400 font-bold">{getSubtreeWordCount(folder.id)} words · {folders.filter(item => item.parentId === folder.id).length} subfolders</p>
                          </button>
                        ))}
                        {!childFolders.length && <div className="text-gray-400 font-bold bg-white rounded-2xl border border-gray-100 p-5">No deeper folders here.</div>}
                      </div>
                    </div>
                    <div>
                      <h3 className="text-xl font-black text-gray-800 mb-3">Playable Sessions</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {sessionsForCurrentFolder.map(session => {
                          const stageProgress = getStageProgress(session.folderId, session.chunkIndex);
                          return (
                            <div key={session.id} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                              <div className="flex justify-between items-start gap-3">
                                <div>
                                  <h4 className="font-black text-gray-800">{session.title}</h4>
                                  <p className="text-sm text-gray-400 font-bold">{session.words.length} target words</p>
                                </div>
                                <span className="text-sm font-black text-yellow-500">{stageProgress?.completed ? `${'★'.repeat(stageProgress.stars || 1)}${'☆'.repeat(3 - (stageProgress.stars || 1))}` : '○○○'}</span>
                              </div>
                              {stageProgress?.completed && <p className="text-xs text-emerald-600 font-black mt-2">Completed · Best accuracy {stageProgress.bestAccuracy || 0}%</p>}
                              <button onClick={() => startSession(session)} className="mt-4 w-full py-3 bg-indigo-600 text-white rounded-xl font-black hover:bg-indigo-700 shadow-sm">Start Stage</button>
                            </div>
                          );
                        })}
                        {!sessionsForCurrentFolder.length && <div className="text-gray-400 font-bold bg-white rounded-2xl border border-gray-100 p-5">No playable vocabulary in this folder yet.</div>}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        }

        function AddMode({ words, setWords, folders, setFolders, setActiveTab }) {
            const [inputText, setInputText] = useState('');
            const [category, setCategory] = useState('English Trial 2026 Pahang');
            const [analysis, setAnalysis] = useState(null);
            const [preview, setPreview] = useState([]);
            const [proposedFolders, setProposedFolders] = useState([]);
            const [selectedPreviewIds, setSelectedPreviewIds] = useState(new Set());
            const [bulkFolderId, setBulkFolderId] = useState('');
            const [duplicateAction, setDuplicateAction] = useState('skip');
            const [importResult, setImportResult] = useState(null);
            const [previewTab, setPreviewTab] = useState('structure');
            const [collapsedFolderIds, setCollapsedFolderIds] = useState(new Set());
            const [docxFile, setDocxFile] = useState(null);
            const [docxDestinationId, setDocxDestinationId] = useState('');
            const [docxState, setDocxState] = useState({ status: 'idle', message: '' });
            const [isDocxDragging, setIsDocxDragging] = useState(false);
            const docxFileInputRef = useRef(null);
            const jsonFileInputRef = useRef(null);

            const previewStatuses = useMemo(() => preview.map(item => ({
                id: item.id,
                ...evaluateImportStatus(item, words, duplicateAction)
            })), [preview, words, duplicateAction]);

            const statusById = useMemo(() => {
                const map = new Map();
                previewStatuses.forEach(status => map.set(status.id, status));
                return map;
            }, [previewStatuses]);

            const summary = useMemo(() => {
                const base = { Ready: 0, Warning: 0, Duplicate: 0, Error: 0, Ignored: 0 };
                previewStatuses.forEach(status => { base[status.status] = (base[status.status] || 0) + 1; });
                return base;
            }, [previewStatuses]);

            const importableCount = preview.filter(item => {
                const status = statusById.get(item.id);
                return status && !['Error', 'Ignored'].includes(status.status) && !(status.status === 'Duplicate' && duplicateAction === 'skip');
            }).length;

            const existingCategories = useMemo(() => {
                const cats = new Set(words.map(w => w.category || 'General'));
                preview.forEach(item => { if (item.category) cats.add(item.category); });
                return Array.from(cats).sort();
            }, [words, preview]);

            const topLevelFolders = useMemo(() => folders
                .filter(folder => !folder.parentId)
                .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))), [folders]);

            useEffect(() => {
                if (!topLevelFolders.length) {
                    setDocxDestinationId('');
                    return;
                }
                if (!topLevelFolders.some(folder => String(folder.id) === String(docxDestinationId))) {
                    setDocxDestinationId(String(topLevelFolders[0].id));
                }
            }, [topLevelFolders, docxDestinationId]);

            const folderOptions = useMemo(() => flattenFolderOptions(proposedFolders), [proposedFolders]);
            const proposedById = useMemo(() => new Map(proposedFolders.map(folder => [folder.id, folder])), [proposedFolders]);
            const folderWordCounts = useMemo(() => {
                const direct = new Map();
                preview.forEach(item => {
                    if (!item.ignored && item.folderId) direct.set(item.folderId, (direct.get(item.folderId) || 0) + 1);
                });
                const total = new Map(direct);
                proposedFolders.forEach(folder => {
                    const count = direct.get(folder.id) || 0;
                    let parentId = folder.parentId;
                    while (parentId) {
                        total.set(parentId, (total.get(parentId) || 0) + count);
                        parentId = proposedById.get(parentId)?.parentId;
                    }
                });
                return { direct, total };
            }, [preview, proposedFolders, proposedById]);

            const structureSummary = useMemo(() => {
                const paperCount = proposedFolders.filter(folder => folder.type === 'PAPER').length;
                const sectionCount = proposedFolders.filter(folder => ['SECTION', 'INSTRUCTIONS', 'QUESTION', 'QUESTION_RANGE', 'PASSAGE', 'PASSAGE_SUBSECTION', 'TEXT', 'OPTIONS', 'UNKNOWN'].includes(folder.type)).length;
                const contentCount = proposedFolders.filter(folder => !['DOCUMENT_TITLE', 'AUTO_PARENT'].includes(folder.type)).length;
                return {
                    paperCount,
                    sectionCount,
                    contentCount,
                    existingFolders: proposedFolders.filter(folder => folder.existingFolderId).length,
                    needsReview: proposedFolders.filter(folder => folder.needsReview && !folder.ignored).length
                };
            }, [proposedFolders]);

            const handleParse = () => {
                const parsed = parseStructuredVocabularyInput(inputText, category, folders);
                setAnalysis(parsed);
                setPreview(parsed.items);
                setProposedFolders(parsed.folders);
                setSelectedPreviewIds(new Set());
                setImportResult(null);
                setPreviewTab('structure');
            };

            const chooseDocxFile = (file) => {
                if (!file) return;
                if (!/\.docx$/i.test(file.name || '')) {
                    setDocxFile(null);
                    setDocxState({ status: 'error', message: 'Please upload a .docx file.' });
                    return;
                }
                setDocxFile(file);
                setDocxState({ status: 'selected', message: `${file.name} is ready to analyse.` });
                setImportResult(null);
            };

            const handleDocxFileChange = (event) => {
                chooseDocxFile(event.target.files?.[0]);
                event.target.value = '';
            };

            const handleDocxDrop = (event) => {
                event.preventDefault();
                setIsDocxDragging(false);
                chooseDocxFile(event.dataTransfer.files?.[0]);
            };

            const handleDocxAnalysis = async () => {
                if (!docxFile) {
                    setDocxState({ status: 'error', message: 'Choose a DOCX file first.' });
                    return;
                }
                const destinationFolder = topLevelFolders.find(folder => String(folder.id) === String(docxDestinationId)) || null;
                if (topLevelFolders.length && !destinationFolder) {
                    setDocxState({ status: 'error', message: 'Choose a destination folder first.' });
                    return;
                }
                setDocxState({ status: 'loading', message: 'Analysing the document in your browser…' });
                try {
                    const parsed = await analyseDocxFile(docxFile, { destinationFolder, existingFolders: folders });
                    setAnalysis(parsed);
                    setPreview(parsed.items);
                    setProposedFolders(parsed.folders);
                    setSelectedPreviewIds(new Set());
                    setImportResult(null);
                    setPreviewTab('structure');
                    setDocxState({ status: 'ready', message: `${parsed.sections.length} sections and ${parsed.items.length} vocabulary entries detected.` });
                } catch (error) {
                    setAnalysis(null);
                    setPreview([]);
                    setProposedFolders([]);
                    setDocxState({ status: 'error', message: error.message || 'The DOCX could not be analysed.' });
                }
            };

            const handleJsonFileChange = (e) => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (event) => {
                    try {
                        const parsed = JSON.parse(event.target.result);
                        if (!Array.isArray(parsed)) throw new Error('Backup file must be an array.');
                        const draftFolders = [];
                        const folderByPath = new Map();
                        const ensureDraftFolder = (pathText, lineNumber) => {
                            const names = cleanCellText(pathText || category || 'General').split('›').map(cleanCellText).filter(Boolean);
                            let parentId = null;
                            let folder = null;
                            names.forEach((name, depth) => {
                                const pathKey = makeFolderPathKey(names.slice(0, depth + 1));
                                folder = folderByPath.get(pathKey);
                                if (!folder) {
                                    folder = { id: makeId('json-folder'), name, parentId, type: depth === 0 ? 'DOCUMENT_TITLE' : 'SECTION', rawHeading: name, sourcePage: null, lineNumber, needsReview: false, existingFolderId: null, ignored: false };
                                    draftFolders.push(folder);
                                    folderByPath.set(pathKey, folder);
                                }
                                parentId = folder.id;
                            });
                            return folder;
                        };
                        const items = parsed.map((item, index) => {
                            const folder = ensureDraftFolder(item.category || category || 'General', index + 1);
                            return ({
                            id: `json-preview-${index}-${Math.random().toString(36).slice(2)}`,
                            lineNumber: index + 1,
                            rawSource: JSON.stringify(item),
                            word: cleanCellText(item.word),
                            pronunciation: cleanCellText(item.pronunciation),
                            meaning: cleanCellText(item.meaning),
                            mandarin: cleanCellText(item.mandarin),
                            category: getFolderPath(folder.id, draftFolders) || cleanCellText(item.category || category || 'General'),
                            folderId: folder.id,
                            section: cleanCellText(item.section),
                            part: cleanCellText(item.part),
                            question: cleanCellText(item.question),
                            sourcePage: item.sourcePage || null,
                            rawHeading: cleanCellText(item.rawHeading),
                            ignored: false
                        });}).filter(item => item.word || item.mandarin || item.meaning);
                        setAnalysis({ items, folders: draftFolders, headings: [], unknownHeadings: [], unrecognised: [], totalLines: parsed.length, source: 'json', documentTitle: category || 'JSON Backup' });
                        setPreview(items);
                        setProposedFolders(draftFolders);
                        setSelectedPreviewIds(new Set());
                        setImportResult(null);
                        setPreviewTab('vocabulary');
                    } catch (error) {
                        setAnalysis({ items: [], folders: [], headings: [], unknownHeadings: [], unrecognised: [{ id: 'json-error', lineNumber: 1, text: 'Invalid JSON backup file.' }], totalLines: 1, source: 'json' });
                        setPreview([]);
                        setProposedFolders([]);
                    }
                    e.target.value = '';
                };
                reader.readAsText(file);
            };

            const updatePreviewItem = (id, field, value) => {
                setPreview(current => current.map(item => item.id === id ? { ...item, [field]: value } : item));
            };

            const togglePreviewSelection = (id) => {
                setSelectedPreviewIds(prev => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id); else next.add(id);
                    return next;
                });
            };

            const selectAllPreview = () => {
                const visibleIds = preview.map(item => item.id);
                setSelectedPreviewIds(prev => prev.size === visibleIds.length ? new Set() : new Set(visibleIds));
            };

            const updateFolderName = (folderId, name) => {
                setProposedFolders(current => current.map(folder => folder.id === folderId ? { ...folder, name } : folder));
                setPreview(current => current.map(item => item.folderId ? { ...item, category: getFolderPath(item.folderId, proposedFolders.map(folder => folder.id === folderId ? { ...folder, name } : folder)) } : item));
            };

            const moveFolder = (folderId, parentId) => {
                if (folderId === parentId) return;
                const descendantIds = new Set();
                const collect = (id) => {
                    proposedFolders.filter(folder => folder.parentId === id).forEach(child => {
                        descendantIds.add(child.id);
                        collect(child.id);
                    });
                };
                collect(folderId);
                if (descendantIds.has(parentId)) return;
                const nextFolders = proposedFolders.map(folder => folder.id === folderId ? { ...folder, parentId: parentId || null } : folder);
                setProposedFolders(nextFolders);
                setPreview(current => current.map(item => item.folderId ? { ...item, category: getFolderPath(item.folderId, nextFolders) } : item));
            };

            const markFolder = (folderId, changes) => {
                setProposedFolders(current => current.map(folder => folder.id === folderId ? { ...folder, ...changes } : folder));
            };

            const treatUnknownAsVocabulary = (folderId) => {
                const folder = proposedById.get(folderId);
                if (!folder) return;
                const parentPath = getFolderPathNames(folder.parentId, proposedFolders);
                const parentFolderId = folder.parentId || proposedFolders.find(item => !item.parentId)?.id || folderId;
                setPreview(current => [{
                    id: makeId('preview-vocab'),
                    lineNumber: folder.lineNumber || 0,
                    rawSource: folder.rawHeading || folder.name,
                    word: folder.name,
                    pronunciation: '',
                    meaning: '',
                    mandarin: '',
                    category: parentPath.join(' › ') || folder.name,
                    folderId: parentFolderId,
                    section: '',
                    part: '',
                    question: '',
                    sourcePage: folder.sourcePage || null,
                    rawHeading: folder.rawHeading || '',
                    ignored: false
                }, ...current]);
                markFolder(folderId, { ignored: true, needsReview: false });
            };

            const applyBulkFolder = () => {
                if (!bulkFolderId || selectedPreviewIds.size === 0) return;
                const nextCategory = getFolderPath(bulkFolderId, proposedFolders);
                setPreview(current => current.map(item => selectedPreviewIds.has(item.id) ? { ...item, folderId: bulkFolderId, category: nextCategory } : item));
            };

            const ignoreSelected = () => {
                setPreview(current => current.map(item => selectedPreviewIds.has(item.id) ? { ...item, ignored: true } : item));
                setSelectedPreviewIds(new Set());
            };

            const deleteSelected = () => {
                setPreview(current => current.filter(item => !selectedPreviewIds.has(item.id)));
                setSelectedPreviewIds(new Set());
            };

            const clearPronunciationSelected = () => {
                setPreview(current => current.map(item => selectedPreviewIds.has(item.id) ? { ...item, pronunciation: '' } : item));
            };

            const restoreIgnored = (id) => {
                setPreview(current => current.map(item => item.id === id ? { ...item, ignored: false } : item));
            };

            const createWordFromPreview = (item, batchId) => ({
                id: Date.now() + Math.random(),
                word: cleanCellText(item.word),
                meaning: cleanCellText(item.meaning),
                pronunciation: cleanCellText(item.pronunciation),
                mandarin: cleanCellText(item.mandarin),
                category: cleanCellText(item.category || 'General'),
                folderId: item.finalFolderId || item.folderId || null,
                section: cleanCellText(item.section),
                part: cleanCellText(item.part),
                question: cleanCellText(item.question),
                sourcePage: item.sourcePage || null,
                rawHeading: item.rawHeading || '',
                rawSource: item.rawSource || '',
                importBatchId: batchId,
                createdAt: new Date().toISOString()
            });

            const importPreviewItems = () => {
                const batchId = `batch-${Date.now()}`;
                const previousWords = words;
                const previousFolders = folders;
                let importedCount = 0;
                let updatedCount = 0;
                let skippedCount = 0;
                let createdFoldersCount = 0;

                const nextFolders = [...folders];
                const folderIdMap = new Map();
                const realPathMap = new Map();
                nextFolders.forEach(folder => {
                    const path = getFolderPathNames(folder.id, nextFolders);
                    if (path.length) realPathMap.set(makeFolderPathKey(path), folder);
                });

                const sortedFolders = [...proposedFolders].filter(folder => !folder.ignored).sort((a, b) => getFolderPathNames(a.id, proposedFolders).length - getFolderPathNames(b.id, proposedFolders).length);
                sortedFolders.forEach(folder => {
                    const proposedPath = getFolderPathNames(folder.id, proposedFolders);
                    const pathKey = makeFolderPathKey(proposedPath);
                    let realFolder = realPathMap.get(pathKey);
                    if (!realFolder) {
                        const parentRealId = folder.parentId ? folderIdMap.get(folder.parentId) : null;
                        realFolder = {
                            id: makeId('folder'),
                            name: cleanCellText(folder.name),
                            parentId: parentRealId || null,
                            type: folder.type,
                            rawHeading: folder.rawHeading || '',
                            sourcePage: folder.sourcePage || null,
                            importBatchId: batchId,
                            createdAt: new Date().toISOString()
                        };
                        nextFolders.push(realFolder);
                        realPathMap.set(pathKey, realFolder);
                        createdFoldersCount += 1;
                    }
                    folderIdMap.set(folder.id, realFolder.id);
                });

                const nextWords = [...words];
                const resolveProposedFolderId = (folderId) => {
                    let current = proposedFolders.find(folder => folder.id === folderId);
                    while (current?.ignored) current = current.parentId ? proposedFolders.find(folder => folder.id === current.parentId) : null;
                    return current?.id || folderId;
                };
                preview.forEach(item => {
                    const resolvedFolderId = resolveProposedFolderId(item.folderId);
                    const realFolderId = folderIdMap.get(resolvedFolderId) || resolvedFolderId || null;
                    const categoryPath = realFolderId ? getFolderPath(realFolderId, nextFolders) : cleanCellText(item.category || 'General');
                    const draftItem = { ...item, finalFolderId: realFolderId, category: categoryPath };
                    const status = evaluateImportStatus(draftItem, nextWords, duplicateAction).status;
                    if (['Error', 'Ignored'].includes(status)) return;
                    const existingIndex = nextWords.findIndex(word => makeImportKey(word.word, word.category) === makeImportKey(draftItem.word, draftItem.category));
                    if (existingIndex !== -1 && duplicateAction === 'skip') {
                        skippedCount += 1;
                        return;
                    }
                    if (existingIndex !== -1 && duplicateAction === 'update') {
                        nextWords[existingIndex] = {
                            ...nextWords[existingIndex],
                            word: cleanCellText(item.word),
                            meaning: cleanCellText(item.meaning),
                            pronunciation: cleanCellText(item.pronunciation),
                            mandarin: cleanCellText(item.mandarin),
                            category: categoryPath,
                            folderId: realFolderId,
                            section: cleanCellText(item.section),
                            part: cleanCellText(item.part),
                            question: cleanCellText(item.question),
                            sourcePage: item.sourcePage || null,
                            rawHeading: item.rawHeading || nextWords[existingIndex].rawHeading || '',
                            rawSource: item.rawSource || nextWords[existingIndex].rawSource || '',
                            updatedAt: new Date().toISOString()
                        };
                        updatedCount += 1;
                        return;
                    }
                    nextWords.push(createWordFromPreview(draftItem, batchId));
                    importedCount += 1;
                });

                setWords(nextWords);
                setFolders(nextFolders);
                setImportResult({ importedCount, updatedCount, skippedCount, createdFoldersCount, batchId, previousWords, previousFolders });
                setPreview([]);
                setAnalysis(null);
                setProposedFolders([]);
                setSelectedPreviewIds(new Set());
            };

            const undoLastImport = () => {
                if (!importResult?.previousWords) return;
                setWords(importResult.previousWords);
                setFolders(importResult.previousFolders || folders);
                setImportResult(null);
            };

            const statusClasses = {
                Ready: 'bg-emerald-50 text-emerald-700 border-emerald-100',
                Warning: 'bg-yellow-50 text-yellow-700 border-yellow-100',
                Duplicate: 'bg-amber-50 text-amber-700 border-amber-100',
                Error: 'bg-red-50 text-red-700 border-red-100',
                Ignored: 'bg-gray-100 text-gray-500 border-gray-200'
            };

            const renderFolderTree = (parentId = null, depth = 0) => {
                const children = proposedFolders.filter(folder => folder.parentId === parentId && !folder.ignored);
                return children.map(folder => {
                    const hasChildren = proposedFolders.some(item => item.parentId === folder.id && !item.ignored);
                    const collapsed = collapsedFolderIds.has(folder.id);
                    return (
                        <div key={folder.id} className="border-l border-indigo-100" style={{ marginLeft: depth ? 16 : 0 }}>
                            <div className={`p-3 my-2 rounded-2xl border ${folder.needsReview ? 'bg-yellow-50 border-yellow-200' : folder.existingFolderId ? 'bg-emerald-50 border-emerald-100' : 'bg-white border-gray-100'}`}>
                                <div className="flex flex-col xl:flex-row xl:items-center gap-3">
                                    <div className="flex items-center gap-2 flex-1 min-w-0">
                                        <button type="button" onClick={() => setCollapsedFolderIds(prev => { const next = new Set(prev); next.has(folder.id) ? next.delete(folder.id) : next.add(folder.id); return next; })} className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                            {hasChildren ? (collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} className="-rotate-90" />) : <Folder size={18} />}
                                        </button>
                                        <input value={folder.name} onChange={e => updateFolderName(folder.id, e.target.value)} className="flex-1 min-w-[180px] p-2 rounded-lg bg-white border-2 border-transparent focus:border-indigo-500 outline-none font-bold text-gray-800" />
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-xs font-black">
                                        <span className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-600">{folder.type}</span>
                                        <span className="px-2 py-1 rounded-lg bg-gray-100 text-gray-600">{folderWordCounts.total.get(folder.id) || 0} words</span>
                                        {folder.sourcePage && <span className="px-2 py-1 rounded-lg bg-gray-100 text-gray-500">Page {folder.sourcePage}</span>}
                                        {folder.existingFolderId && <span className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-700">Existing Folder</span>}
                                        {folder.needsReview && <span className="px-2 py-1 rounded-lg bg-yellow-100 text-yellow-700">Needs Review</span>}
                                    </div>
                                </div>
                                <div className="flex flex-col lg:flex-row gap-2 mt-3">
                                    <select value={folder.parentId || ''} onChange={e => moveFolder(folder.id, e.target.value)} className="px-3 py-2 rounded-lg bg-gray-50 border-2 border-transparent focus:border-indigo-500 outline-none text-sm font-bold">
                                        <option value="">Top level</option>
                                        {folderOptions.filter(option => option.id !== folder.id).map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                                    </select>
                                    {folder.needsReview && (
                                        <div className="flex flex-wrap gap-2">
                                            <button onClick={() => markFolder(folder.id, { needsReview: false, type: 'SECTION' })} className="px-3 py-2 rounded-lg bg-yellow-500 text-white font-bold text-sm">Treat as Folder</button>
                                            <button onClick={() => treatUnknownAsVocabulary(folder.id)} className="px-3 py-2 rounded-lg bg-white border border-yellow-200 text-yellow-700 font-bold text-sm">Treat as Vocabulary</button>
                                            <button onClick={() => markFolder(folder.id, { ignored: true, needsReview: false })} className="px-3 py-2 rounded-lg bg-white border border-gray-200 text-gray-500 font-bold text-sm">Ignore</button>
                                        </div>
                                    )}
                                </div>
                            </div>
                            {hasChildren && !collapsed && renderFolderTree(folder.id, depth + 1)}
                        </div>
                    );
                });
            };

            return (
                <div className="h-full flex flex-col p-4 md:p-6 max-w-6xl mx-auto w-full overflow-y-auto custom-scrollbar">
                    <h2 className="text-3xl font-black text-gray-800 mb-2">Import Vocabulary</h2>
                    <p className="text-sm text-gray-400 font-medium mb-6">Upload a DOCX, use Smart Paste, or restore JSON. Every method shows a preview before import.</p>

                    {importResult && (
                        <div className="bg-emerald-50 border-2 border-emerald-100 rounded-3xl p-5 mb-6">
                            <h3 className="text-xl font-black text-emerald-800 mb-1">Import Complete</h3>
                            <p className="text-sm text-emerald-700 mb-4">{importResult.createdFoldersCount || 0} folders created, {importResult.importedCount} vocabulary items imported, {importResult.updatedCount} updated, {importResult.skippedCount} skipped.</p>
                            <div className="flex flex-wrap gap-3">
                                <button onClick={undoLastImport} className="px-4 py-3 bg-white border-2 border-emerald-200 text-emerald-700 rounded-xl font-bold hover:bg-emerald-100 transition-colors">Undo Last Import</button>
                                <button onClick={() => setActiveTab('study')} className="px-4 py-3 bg-emerald-600 text-white rounded-xl font-bold shadow-sm hover:bg-emerald-700 transition-colors">Done</button>
                            </div>
                        </div>
                    )}

                    <div className="bg-white p-5 md:p-6 rounded-3xl shadow-sm border border-cyan-100 mb-5">
                        <div className="flex items-center gap-3 mb-5">
                            <div className="w-11 h-11 bg-cyan-100 text-cyan-700 rounded-2xl flex items-center justify-center"><Upload size={22} /></div>
                            <div>
                                <h3 className="text-xl font-black text-gray-800">Upload DOCX</h3>
                                <p className="text-xs text-gray-400 font-bold">The Word file stays in this browser and is never sent to another service</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-4">
                            <div>
                                <label className="block text-sm font-bold text-gray-400 uppercase tracking-widest mb-2">Destination</label>
                                <select
                                    value={docxDestinationId}
                                    onChange={event => setDocxDestinationId(event.target.value)}
                                    className="w-full p-4 bg-gray-50 rounded-2xl border-2 border-transparent focus:border-cyan-500 outline-none font-bold"
                                >
                                    {!topLevelFolders.length && <option value="">Top level (no folders exist yet)</option>}
                                    {topLevelFolders.map(folder => <option key={folder.id} value={String(folder.id)}>{folder.name}</option>)}
                                </select>
                                <p className="mt-2 text-xs text-gray-400">The document and its section folders will be created or reused inside this top-level folder.</p>
                            </div>
                            <div>
                                <input ref={docxFileInputRef} type="file" accept=".docx" onChange={handleDocxFileChange} className="hidden" />
                                <div
                                    onDragEnter={event => { event.preventDefault(); setIsDocxDragging(true); }}
                                    onDragOver={event => { event.preventDefault(); setIsDocxDragging(true); }}
                                    onDragLeave={() => setIsDocxDragging(false)}
                                    onDrop={handleDocxDrop}
                                    className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${isDocxDragging ? 'border-cyan-500 bg-cyan-50' : 'border-cyan-200 bg-cyan-50/40'}`}
                                >
                                    <p className="font-black text-gray-700 break-words">{docxFile ? docxFile.name : 'Drop DOCX here'}</p>
                                    <p className="my-2 text-xs font-bold uppercase tracking-widest text-gray-400">or</p>
                                    <button type="button" onClick={() => docxFileInputRef.current?.click()} className="px-4 py-3 rounded-xl bg-white border-2 border-cyan-100 text-cyan-700 font-black hover:bg-cyan-50">Choose DOCX File</button>
                                    <p className="mt-3 text-xs text-gray-400">Accepted: .docx · Maximum 20 MB</p>
                                </div>
                            </div>
                        </div>
                        {docxState.message && <p className={`mt-4 text-sm font-bold ${docxState.status === 'error' ? 'text-red-600' : docxState.status === 'ready' ? 'text-emerald-600' : 'text-cyan-700'}`}>{docxState.message}</p>}
                        <button
                            type="button"
                            onClick={handleDocxAnalysis}
                            disabled={!docxFile || docxState.status === 'loading'}
                            className="mt-4 w-full py-4 bg-cyan-600 text-white rounded-2xl font-black shadow-lg hover:bg-cyan-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                            {docxState.status === 'loading' ? 'Analysing Document…' : 'Analyse Document'}
                        </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-5 mb-6">
                        <div className="bg-white p-5 md:p-6 rounded-3xl shadow-sm border">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-11 h-11 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center"><Plus size={22} /></div>
                                <div>
                                    <h3 className="text-xl font-black text-gray-800">Smart Entry</h3>
                                    <p className="text-xs text-gray-400 font-bold">Structured document, paper, part, question, passage, text</p>
                                </div>
                            </div>
                            <label className="block text-sm font-bold text-gray-400 uppercase tracking-widest mb-2">Default Main Folder</label>
                            <input value={category} onChange={e => setCategory(e.target.value)} list="import-category-options" className="w-full p-4 bg-gray-50 rounded-2xl border-2 border-transparent focus:border-indigo-500 outline-none mb-4 font-bold" placeholder="e.g. Form 2 Unit 6" />
                            <datalist id="import-category-options">
                                {existingCategories.map(cat => <option key={cat} value={cat} />)}
                            </datalist>

                            <label className="block text-sm font-bold text-gray-400 uppercase tracking-widest mb-2">Paste Structured Vocabulary</label>
                            <p className="text-xs text-gray-400 mb-2">Paper, Part, Question, Passage, Text, Options, headings, and vocabulary rows are analysed together.</p>
                            <textarea value={inputText} onChange={e => setInputText(e.target.value)} className="w-full h-72 p-4 bg-gray-50 rounded-2xl border-2 border-transparent focus:border-indigo-500 outline-none font-mono mb-4 text-sm" placeholder={"English Trial 2026 Pahang\n\nPage 1 - Paper 1 - Part 1 - Questions 1-4\n\nPart 1 - Instructions\n1. stimuli [information used for questions] 题目材料\n\nQuestion 1 - School Recycling Sale\n1. organise [to plan and arrange] 组织；安排"} />
                            <button onClick={handleParse} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg hover:bg-indigo-700 transition-colors">Analyse Structure</button>
                        </div>

                        <div className="bg-white p-5 md:p-6 rounded-3xl shadow-sm border">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-11 h-11 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center"><Upload size={22} /></div>
                                <div>
                                    <h3 className="text-xl font-black text-gray-800">JSON Backup</h3>
                                    <p className="text-xs text-gray-400 font-bold">Restore or merge an exported backup safely</p>
                                </div>
                            </div>
                            <p className="text-sm text-gray-500 mb-5">JSON backup import also checks duplicates before anything is written into your collection.</p>
                            <input type="file" accept=".json" ref={jsonFileInputRef} onChange={handleJsonFileChange} className="hidden" />
                            <button onClick={() => jsonFileInputRef.current?.click()} className="w-full py-4 bg-white border-2 border-emerald-100 text-emerald-600 rounded-2xl font-bold hover:bg-emerald-50 transition-colors">
                                Choose JSON File
                            </button>
                        </div>
                    </div>

                    {analysis && (
                        <div className="bg-indigo-50 rounded-3xl p-4 md:p-6 border-2 border-indigo-100 mb-6">
                            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-5">
                                <div>
                                    <h3 className="text-2xl font-black text-indigo-950">{analysis.documentTitle || category}</h3>
                                    <p className="text-sm text-indigo-700 font-medium">
                                        {analysis.source === 'docx'
                                            ? `${analysis.sections?.length || 0} sections detected · ${preview.length} vocabulary entries detected`
                                            : `${analysis.totalLines} relevant lines processed, ${preview.length} vocabulary items, ${analysis.headings.length} headings recognised, ${analysis.unrecognised.length} unknown lines.`}
                                    </p>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 text-sm">
                                    {analysis.source !== 'docx' && <div className="px-3 py-2 rounded-xl border font-black text-center bg-white text-indigo-700 border-indigo-100">{structureSummary.paperCount} Papers</div>}
                                    <div className="px-3 py-2 rounded-xl border font-black text-center bg-white text-indigo-700 border-indigo-100">{structureSummary.sectionCount} Sections</div>
                                    <div className="px-3 py-2 rounded-xl border font-black text-center bg-white text-indigo-700 border-indigo-100">{structureSummary.contentCount} Folders</div>
                                    {['Ready', 'Warning', 'Duplicate', 'Error', 'Ignored'].map(label => (
                                        <div key={label} className={`px-3 py-2 rounded-xl border font-black text-center ${statusClasses[label]}`}>
                                            {summary[label] || 0} {label}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {analysis.source === 'docx' && analysis.sectionCounts?.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 mb-4">
                                    {analysis.sectionCounts.map(section => (
                                        <div key={section.name} className="flex items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-white px-3 py-2 text-sm">
                                            <span className="min-w-0 break-words font-bold text-gray-700">{section.name}</span>
                                            <span className="shrink-0 font-black text-indigo-600">{section.count}</span>
                                        </div>
                                    ))}
                                    <div className="flex items-center justify-between gap-3 rounded-xl bg-indigo-600 px-3 py-2 text-sm text-white">
                                        <span className="font-black">TOTAL</span>
                                        <span className="font-black">{preview.length}</span>
                                    </div>
                                </div>
                            )}

                            {analysis.source === 'docx' && ((analysis.warnings?.length || 0) > 0 || (analysis.errors?.length || 0) > 0) && (
                                <div className="rounded-2xl border border-yellow-200 bg-yellow-50 p-4 mb-4 text-sm">
                                    {(analysis.errors || []).map((message, index) => <p key={`error-${index}`} className="font-bold text-red-700">Error: {message}</p>)}
                                    {(analysis.warnings || []).map((message, index) => <p key={`warning-${index}`} className="font-medium text-yellow-800">Warning: {message}</p>)}
                                </div>
                            )}

                            {summary.Duplicate > 0 && (
                                <div className="bg-white border border-amber-100 rounded-2xl p-4 mb-4">
                                    <h4 className="font-black text-amber-800 mb-2">Existing word detected</h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        {[
                                            ['skip', 'Skip existing'],
                                            ['update', 'Update existing'],
                                            ['keep', 'Keep both']
                                        ].map(([value, label]) => (
                                            <button key={value} onClick={() => setDuplicateAction(value)} className={`py-3 rounded-xl font-bold border-2 transition-colors ${duplicateAction === value ? 'bg-amber-500 border-amber-500 text-white' : 'bg-white border-amber-100 text-amber-700 hover:bg-amber-50'}`}>
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                    <p className="text-xs text-amber-600 mt-2 font-bold">This choice applies to all duplicate rows. Default is Skip existing.</p>
                                </div>
                            )}

                            {preview.length > 0 && (
                                <div className="bg-white rounded-2xl border border-indigo-100 p-3 mb-4">
                                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <button onClick={selectAllPreview} className="px-3 py-2 rounded-lg bg-gray-100 text-gray-700 font-bold hover:bg-gray-200 transition-colors">
                                                {selectedPreviewIds.size === preview.length ? 'Clear Selection' : 'Select All'}
                                            </button>
                                            <span className="text-sm text-gray-400 font-bold">{selectedPreviewIds.size} selected</span>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <select value={bulkFolderId} onChange={e => setBulkFolderId(e.target.value)} className="px-3 py-2 bg-gray-50 rounded-lg border-2 border-transparent focus:border-indigo-500 outline-none text-sm font-bold min-w-[240px]">
                                                <option value="">Move selected to...</option>
                                                {folderOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                                            </select>
                                            <button onClick={applyBulkFolder} className="px-3 py-2 rounded-lg bg-indigo-50 text-indigo-600 font-bold hover:bg-indigo-100 transition-colors">Move to Folder</button>
                                            <button onClick={clearPronunciationSelected} className="px-3 py-2 rounded-lg bg-gray-50 text-gray-600 font-bold hover:bg-gray-100 transition-colors">Clear Pronunciation</button>
                                            <button onClick={ignoreSelected} className="px-3 py-2 rounded-lg bg-yellow-50 text-yellow-700 font-bold hover:bg-yellow-100 transition-colors">Ignore Selected</button>
                                            <button onClick={deleteSelected} className="px-3 py-2 rounded-lg bg-red-50 text-red-600 font-bold hover:bg-red-100 transition-colors">Delete Selected</button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-wrap gap-2 mb-4">
                                <button onClick={() => setPreviewTab('structure')} className={`px-4 py-3 rounded-xl font-black ${previewTab === 'structure' ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-600 border border-indigo-100'}`}>Structure Preview</button>
                                <button onClick={() => setPreviewTab('vocabulary')} className={`px-4 py-3 rounded-xl font-black ${previewTab === 'vocabulary' ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-600 border border-indigo-100'}`}>Vocabulary Preview</button>
                            </div>

                            {previewTab === 'structure' && (
                                <div className="bg-white rounded-2xl border border-indigo-100 p-4 mb-4">
                                    <div className="flex items-center justify-between gap-3 mb-3">
                                        <h4 className="font-black text-gray-800">Structure Detected</h4>
                                        <p className="text-xs font-bold text-gray-400">{structureSummary.existingFolders} existing folders reused, {structureSummary.needsReview} need review</p>
                                    </div>
                                    <div className="max-h-[620px] overflow-y-auto custom-scrollbar pr-2">
                                        {renderFolderTree()}
                                    </div>
                                </div>
                            )}

                            {previewTab === 'vocabulary' && (
                            <div className="overflow-x-auto custom-scrollbar bg-white rounded-2xl border border-indigo-100">
                                <table className="w-full min-w-[980px] text-sm">
                                    <thead className="bg-gray-50 text-gray-400 uppercase tracking-wider text-xs">
                                        <tr>
                                            <th className="p-3 text-left">Select</th>
                                            <th className="p-3 text-left">Status</th>
                                            <th className="p-3 text-left">Destination Folder</th>
                                            <th className="p-3 text-left">Word / Phrase</th>
                                            <th className="p-3 text-left">Chinese Meaning</th>
                                            <th className="p-3 text-left">English Meaning</th>
                                            <th className="p-3 text-left">Pronunciation</th>
                                            <th className="p-3 text-left">Part / Question</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {preview.map(item => {
                                            const status = statusById.get(item.id) || evaluateImportStatus(item, words, duplicateAction);
                                            return (
                                                <tr key={item.id} className={`${item.ignored ? 'opacity-60' : ''} border-t border-gray-100`}>
                                                    <td className="p-3 align-top">
                                                        <button onClick={() => togglePreviewSelection(item.id)} className="text-indigo-500">
                                                            {selectedPreviewIds.has(item.id) ? <CheckSquare size={20} /> : <Square size={20} />}
                                                        </button>
                                                    </td>
                                                    <td className="p-3 align-top">
                                                        <div className={`inline-flex px-2 py-1 rounded-lg border text-xs font-black ${statusClasses[status.status] || statusClasses.Warning}`}>{status.status}</div>
                                                        <p className="text-[11px] text-gray-400 mt-1 max-w-[140px]">{status.message}</p>
                                                        {item.ignored && <button onClick={() => restoreIgnored(item.id)} className="text-xs text-indigo-600 font-bold mt-1">Restore</button>}
                                                    </td>
                                                    <td className="p-3 align-top">
                                                        <select value={item.folderId || ''} onChange={e => { const id = e.target.value; updatePreviewItem(item.id, 'folderId', id); updatePreviewItem(item.id, 'category', getFolderPath(id, proposedFolders)); }} className="w-full min-w-[240px] p-2 bg-gray-50 rounded-lg border-2 border-transparent focus:border-indigo-500 outline-none">
                                                            {folderOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                                                        </select>
                                                    </td>
                                                    {['word', 'mandarin', 'meaning', 'pronunciation'].map(field => (
                                                        <td key={field} className="p-3 align-top">
                                                            <input value={item[field] || ''} onChange={e => updatePreviewItem(item.id, field, e.target.value)} className="w-full min-w-[140px] p-2 bg-gray-50 rounded-lg border-2 border-transparent focus:border-indigo-500 outline-none" />
                                                        </td>
                                                    ))}
                                                    <td className="p-3 align-top text-xs text-gray-500 min-w-[160px]">
                                                        {item.sourcePage ? `Page ${item.sourcePage}` : '-'}
                                                        <p className="text-[11px] text-gray-300 mt-1 line-clamp-2">Line {item.lineNumber}: {item.rawSource}</p>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            )}

                            {analysis.unrecognised.length > 0 && (
                                <div className="bg-white border border-red-100 rounded-2xl p-4 mt-4">
                                    <h4 className="font-black text-red-700 mb-3">{analysis.unrecognised.length} lines could not be recognised</h4>
                                    <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar">
                                        {analysis.unrecognised.map(line => (
                                            <div key={line.id} className="p-3 bg-red-50 rounded-xl text-sm">
                                                <p className="font-bold text-red-700">Line {line.lineNumber}</p>
                                                <p className="font-mono text-red-600 break-words">{line.text}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-5">
                                <p className="text-sm text-indigo-700 font-bold">Folders are proposed only until you import. Page headings are saved as metadata, not folders.</p>
                                <button
                                    onClick={importPreviewItems}
                                    disabled={importableCount === 0}
                                    className="px-6 py-4 bg-emerald-500 text-white rounded-2xl font-black shadow-lg hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                >
                                    {analysis.source === 'docx' ? `Import ${importableCount} Entries` : `Create Folders & Import ${importableCount} Words`}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            );
        }

        function ListMode({ words, setWords, folders, setFolders }) {
            const [search, setSearch] = useState('');
            const [pendingImport, setPendingImport] = useState(null);
            const [pendingImportFolders, setPendingImportFolders] = useState([]);
            const [selectedIds, setSelectedIds] = useState(new Set());
            const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
            const [currentFolderId, setCurrentFolderId] = useState(null);
            const [viewAllDescendants, setViewAllDescendants] = useState(false);
            const [manageFoldersMode, setManageFoldersMode] = useState(false);
            const [selectedFolderIds, setSelectedFolderIds] = useState(new Set());
            const [activeFolderMenuId, setActiveFolderMenuId] = useState(null);
            const [folderDialog, setFolderDialog] = useState(null);
            const [folderDraft, setFolderDraft] = useState({ name: '', parentId: '' });
            const [folderValidation, setFolderValidation] = useState('');
            const [folderFeedback, setFolderFeedback] = useState('');
            const folderFeedbackTimerRef = useRef(null);
            const [editingId, setEditingId] = useState(null);
            const [editDraft, setEditDraft] = useState({
                word: '',
                pronunciation: '',
                mandarin: '',
                meaning: '',
                category: 'General'
            });
            const [shareFeedback, setShareFeedback] = useState('');
            const fileInputRef = useRef(null);

            useEffect(() => () => {
                if (folderFeedbackTimerRef.current) window.clearTimeout(folderFeedbackTimerRef.current);
            }, []);

            const showFolderFeedback = (message) => {
                setFolderFeedback(message);
                if (folderFeedbackTimerRef.current) window.clearTimeout(folderFeedbackTimerRef.current);
                folderFeedbackTimerRef.current = window.setTimeout(() => setFolderFeedback(''), 2200);
            };

            const copyShareLink = async (folderId) => {
                const shareUrl = new URL(window.location.href);
                shareUrl.search = '';
                shareUrl.hash = '';
                shareUrl.searchParams.set('folder', String(folderId));
                try {
                    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
                    await navigator.clipboard.writeText(shareUrl.toString());
                } catch (error) {
                    const textarea = document.createElement('textarea');
                    textarea.value = shareUrl.toString();
                    textarea.style.position = 'fixed';
                    textarea.style.opacity = '0';
                    document.body.appendChild(textarea);
                    textarea.select();
                    const copied = document.execCommand('copy');
                    document.body.removeChild(textarea);
                    if (!copied) {
                        setShareFeedback('Copy failed. Please copy the address from your browser.');
                        return;
                    }
                }
                setShareFeedback('Share link copied!');
                window.setTimeout(() => setShareFeedback(''), 2200);
            };

            const pendingImportSummary = useMemo(() => {
                if (!pendingImport) return null;
                const existingKeys = new Set(words.map(word => makeImportKey(word.word, word.category)));
                const existing = pendingImport.filter(item => existingKeys.has(makeImportKey(item.word, item.category))).length;
                return {
                    total: pendingImport.length,
                    existing,
                    fresh: pendingImport.length - existing
                };
            }, [pendingImport, words]);

            const editCategoryOptions = useMemo(() => {
                const cats = new Set(words.map(w => w.category || 'General'));
                return Array.from(cats).sort();
            }, [words]);

            const deleteWord = (id) => {
                setWords(words.filter(w => w.id !== id));
                if (editingId === id) setEditingId(null);
            };

            const startEdit = (word) => {
                setEditingId(word.id);
                setSelectedIds(prev => {
                    const next = new Set(prev);
                    next.delete(word.id);
                    return next;
                });
                setEditDraft({
                    word: word.word || '',
                    pronunciation: word.pronunciation || '',
                    mandarin: word.mandarin || '',
                    meaning: word.meaning || '',
                    category: word.category || 'General'
                });
            };

            const cancelEdit = () => {
                setEditingId(null);
                setEditDraft({
                    word: '',
                    pronunciation: '',
                    mandarin: '',
                    meaning: '',
                    category: 'General'
                });
            };

            const updateEditDraft = (field, value) => {
                setEditDraft(current => ({ ...current, [field]: value }));
            };

            const saveEdit = (id) => {
                const cleaned = {
                    word: editDraft.word.trim().replace(/\s+/g, ' '),
                    pronunciation: editDraft.pronunciation.trim(),
                    mandarin: editDraft.mandarin.trim(),
                    meaning: editDraft.meaning.trim(),
                    category: editDraft.category.trim().replace(/\s+/g, ' ') || 'General'
                };

                if (!cleaned.word || !cleaned.mandarin) return;

                setWords(words.map(w => w.id === id ? { ...w, ...cleaned } : w));
                cancelEdit();
            };

            const handleDownload = () => {
                const dataStr = JSON.stringify({
                    version: 2,
                    exportedAt: new Date().toISOString(),
                    folders,
                    words
                }, null, 2);
                const blob = new Blob([dataStr], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `vocab_backup_${new Date().toISOString().split('T')[0]}.json`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            };

            const handleFileChange = (e) => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (event) => {
                    try {
                        const parsed = JSON.parse(event.target.result);
                        const incomingWords = Array.isArray(parsed) ? parsed : Array.isArray(parsed.words) ? parsed.words : [];
                        const incomingFolders = Array.isArray(parsed?.folders) ? parsed.folders : [];
                        if (Array.isArray(incomingWords)) {
                            const validData = incomingWords.filter(item => item.word).map(item => ({
                                ...item,
                                id: item.id || Date.now() + Math.random(),
                                word: cleanCellText(item.word),
                                pronunciation: cleanCellText(item.pronunciation),
                                meaning: cleanCellText(item.meaning),
                                mandarin: cleanCellText(item.mandarin),
                                category: cleanCellText(item.category || 'General')
                            }));
                            if (validData.length > 0) {
                                setPendingImport(validData);
                                setPendingImportFolders(incomingFolders);
                            }
                        }
                    } catch (error) {
                        console.error("Invalid JSON file");
                    }
                    e.target.value = '';
                };
                reader.readAsText(file);
            };

            const handleImportAction = (action) => {
                if (action === 'replace') {
                    setWords(pendingImport);
                    setFolders(pendingImportFolders);
                } else {
                    const nextWords = [...words];
                    const nextFolders = [...folders];
                    const folderIdMap = new Map();
                    const realPathMap = new Map();
                    nextFolders.forEach(folder => {
                        const path = getFolderPathNames(folder.id, nextFolders);
                        if (path.length) realPathMap.set(makeFolderPathKey(path), folder);
                    });
                    pendingImportFolders
                        .slice()
                        .sort((a, b) => getFolderPathNames(a.id, pendingImportFolders).length - getFolderPathNames(b.id, pendingImportFolders).length)
                        .forEach(folder => {
                            const path = getFolderPathNames(folder.id, pendingImportFolders);
                            const pathKey = makeFolderPathKey(path);
                            let realFolder = realPathMap.get(pathKey);
                            if (!realFolder) {
                                realFolder = {
                                    ...folder,
                                    id: makeId('folder'),
                                    parentId: folder.parentId ? folderIdMap.get(folder.parentId) : null,
                                    importedAt: new Date().toISOString()
                                };
                                nextFolders.push(realFolder);
                                realPathMap.set(pathKey, realFolder);
                            }
                            folderIdMap.set(folder.id, realFolder.id);
                        });
                    pendingImport.forEach(item => {
                        const mappedFolderId = item.folderId ? folderIdMap.get(item.folderId) || item.folderId : null;
                        const mappedCategory = mappedFolderId ? getFolderPath(mappedFolderId, nextFolders) : item.category;
                        const mappedItem = { ...item, folderId: mappedFolderId, category: mappedCategory };
                        const existingIndex = nextWords.findIndex(word => makeImportKey(word.word, word.category) === makeImportKey(mappedItem.word, mappedItem.category));
                        if (existingIndex !== -1 && action === 'skip') return;
                        if (existingIndex !== -1 && action === 'update') {
                            nextWords[existingIndex] = {
                                ...nextWords[existingIndex],
                                ...mappedItem,
                                id: nextWords[existingIndex].id,
                                updatedAt: new Date().toISOString()
                            };
                            return;
                        }
                        nextWords.push({
                            ...mappedItem,
                            id: action === 'keep' || existingIndex === -1 ? Date.now() + Math.random() : item.id,
                            createdAt: item.createdAt || new Date().toISOString()
                        });
                    });
                    setWords(nextWords);
                    setFolders(nextFolders);
                }
                setPendingImport(null);
                setPendingImportFolders([]);
            };

            const folderById = useMemo(() => new Map(folders.map(folder => [folder.id, folder])), [folders]);
            const currentFolder = currentFolderId ? folderById.get(currentFolderId) : null;
            const childFolders = useMemo(() => folders.filter(folder => (folder.parentId || null) === (currentFolderId || null)), [folders, currentFolderId]);
            const breadcrumb = useMemo(() => {
                const path = [];
                let current = currentFolder;
                const seen = new Set();
                while (current && !seen.has(current.id)) {
                    seen.add(current.id);
                    path.unshift(current);
                    current = current.parentId ? folderById.get(current.parentId) : null;
                }
                return path;
            }, [currentFolder, folderById]);

            const subtreeIds = (folderId) => getFolderAndDescendantIds(folderId, folders);
            const subtreeWordCount = (folderId) => {
                const ids = new Set(subtreeIds(folderId));
                return words.filter(word => word.folderId && ids.has(word.folderId)).length;
            };
            const directWordCount = (folderId) => words.filter(word => word.folderId === folderId).length;
            const childFolderCount = (folderId) => folders.filter(folder => folder.parentId === folderId).length;
            const descendantFolderCount = (folderId) => Math.max(0, subtreeIds(folderId).length - 1);
            const folderPathLabel = currentFolderId ? currentFolder?.name || 'Folder' : 'All Folders';
            const currentFolderTotalWords = currentFolderId ? subtreeWordCount(currentFolderId) : 0;
            const currentFolderSubfolders = currentFolderId ? childFolderCount(currentFolderId) : 0;
            const folderSummaryLabel = currentFolderId
                ? currentFolderSubfolders === 0
                    ? `${currentFolderTotalWords} words`
                    : `${currentFolderTotalWords} words · ${currentFolderSubfolders} subfolders`
                : `${folders.filter(folder => !folder.parentId).length} major folders · ${words.length} total words`;
            const folderMoveOptions = useMemo(() => folders.map(folder => ({
                id: folder.id,
                name: folder.name,
                label: getFolderPath(folder.id, folders)
            })).sort((a, b) => a.label.localeCompare(b.label)), [folders]);
            const emptyLeafFolders = useMemo(() => folders.filter(folder => directWordCount(folder.id) === 0 && subtreeWordCount(folder.id) === 0 && childFolderCount(folder.id) === 0), [folders, words]);

            const filtered = words.filter(w => {
                const normalizedSearch = search.toLowerCase();
                const matchSearch = (w.word || '').toLowerCase().includes(normalizedSearch)
                    || (w.mandarin || '').includes(search)
                    || (w.meaning || '').toLowerCase().includes(normalizedSearch)
                    || (w.pronunciation || '').toLowerCase().includes(normalizedSearch);
                if (!matchSearch) return false;
                if (!currentFolderId) return Boolean(search);
                if (search || viewAllDescendants) {
                    const ids = new Set(subtreeIds(currentFolderId));
                    return w.folderId ? ids.has(w.folderId) : false;
                }
                return w.folderId === currentFolderId;
            });

            const openFolder = (folderId) => {
                setCurrentFolderId(folderId);
                setViewAllDescendants(false);
                setSelectedIds(new Set());
                setSelectedFolderIds(new Set());
                setActiveFolderMenuId(null);
                setEditingId(null);
            };

            const viewAllFolderWords = (folderId) => {
                setCurrentFolderId(folderId);
                setViewAllDescendants(true);
                setSelectedIds(new Set());
                setSelectedFolderIds(new Set());
                setActiveFolderMenuId(null);
                setEditingId(null);
            };

            const goToFolder = (folderId) => {
                setCurrentFolderId(folderId || null);
                setViewAllDescendants(false);
                setSelectedIds(new Set());
                setSelectedFolderIds(new Set());
                setActiveFolderMenuId(null);
                setEditingId(null);
            };

            const recategorizeWords = (wordList, folderList, affectedIds = null) => {
                const affected = affectedIds ? new Set(affectedIds) : null;
                return wordList.map(word => {
                    if (!word.folderId || !folderList.some(folder => folder.id === word.folderId)) return word;
                    if (affected && !affected.has(word.folderId)) return word;
                    return { ...word, category: getFolderPath(word.folderId, folderList) || word.category || 'General' };
                });
            };

            const getFolderStats = (folderId, folderList = folders, wordList = words) => {
                const ids = getFolderAndDescendantIds(folderId, folderList);
                const idSet = new Set(ids);
                return {
                    directWords: wordList.filter(word => word.folderId === folderId).length,
                    totalWords: wordList.filter(word => word.folderId && idSet.has(word.folderId)).length,
                    directSubfolders: folderList.filter(folder => folder.parentId === folderId).length,
                    descendantSubfolders: Math.max(0, ids.length - 1),
                    ids
                };
            };

            const toggleFolderSelection = (folderId) => {
                setSelectedFolderIds(prev => {
                    const next = new Set(prev);
                    next.has(folderId) ? next.delete(folderId) : next.add(folderId);
                    return next;
                });
                setActiveFolderMenuId(null);
            };

            const openRenameFolder = (folder) => {
                setFolderDraft({ name: folder.name || '', parentId: folder.parentId || '' });
                setFolderValidation('');
                setFolderDialog({ type: 'rename', folderId: folder.id });
                setActiveFolderMenuId(null);
            };

            const openCreateFolder = () => {
                setFolderDraft({ name: '', parentId: currentFolderId || '' });
                setFolderValidation('');
                setFolderDialog({ type: 'create' });
                setActiveFolderMenuId(null);
            };

            const openMoveFolder = (folder) => {
                setFolderDraft({ name: folder.name || '', parentId: folder.parentId || '' });
                setFolderDialog({ type: 'move', folderId: folder.id, folderIds: [folder.id] });
                setActiveFolderMenuId(null);
            };

            const openBulkMoveFolders = () => {
                const folderIds = Array.from(selectedFolderIds);
                setFolderDraft({ name: '', parentId: currentFolderId || '' });
                setFolderDialog({ type: 'move', folderIds });
                setActiveFolderMenuId(null);
            };

            const openDeleteFolder = (folder) => {
                setFolderDialog({ type: 'delete', folderIds: [folder.id] });
                setActiveFolderMenuId(null);
            };

            const openBulkDeleteFolders = () => {
                setFolderDialog({ type: 'delete', folderIds: Array.from(selectedFolderIds) });
                setActiveFolderMenuId(null);
            };

            const closeFolderDialog = () => {
                setFolderDialog(null);
                setFolderDraft({ name: '', parentId: '' });
                setFolderValidation('');
            };

            const getTopLevelFolderIds = (ids = []) => {
                const selected = new Set(ids);
                return ids.filter(folderId => {
                    let parentId = folderById.get(folderId)?.parentId;
                    const seen = new Set();
                    while (parentId && !seen.has(parentId)) {
                        if (selected.has(parentId)) return false;
                        seen.add(parentId);
                        parentId = folderById.get(parentId)?.parentId;
                    }
                    return true;
                });
            };

            const getDeleteSummary = (folderIds = []) => {
                const topIds = getTopLevelFolderIds(folderIds).filter(id => folderById.has(id));
                const ids = new Set();
                topIds.forEach(folderId => getFolderAndDescendantIds(folderId, folders).forEach(id => ids.add(id)));
                return {
                    topIds,
                    ids: Array.from(ids),
                    wordsCount: words.filter(word => word.folderId && ids.has(word.folderId)).length,
                    subfoldersCount: Math.max(0, ids.size - topIds.length),
                    folderCount: topIds.length
                };
            };

            const handleRenameFolder = () => {
                const folder = folderDialog?.folderId ? folderById.get(folderDialog.folderId) : null;
                const name = folderDraft.name.trim().replace(/\s+/g, ' ');
                if (!folder || !name) return;
                const nextFolders = folders.map(item => item.id === folder.id ? { ...item, name, updatedAt: new Date().toISOString() } : item);
                const affectedIds = getFolderAndDescendantIds(folder.id, nextFolders);
                setFolders(nextFolders);
                setWords(current => recategorizeWords(current, nextFolders, affectedIds));
                closeFolderDialog();
            };

            const handleCreateFolder = (event) => {
                event?.preventDefault();
                const name = folderDraft.name.trim().replace(/\s+/g, ' ');
                const requestedParentId = folderDraft.parentId || null;
                const parentFolder = requestedParentId
                    ? folders.find(folder => String(folder.id) === String(requestedParentId))
                    : null;
                const parentId = parentFolder?.id || null;
                if (!name) {
                    setFolderValidation('Enter a folder name.');
                    return;
                }
                if (requestedParentId && !parentFolder) {
                    setFolderValidation('The selected destination no longer exists. Choose another folder.');
                    return;
                }
                const normalizedName = name.toLocaleLowerCase();
                const duplicate = folders.some(folder => (
                    String(folder.parentId || '') === String(parentId || '')
                    && String(folder.name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase() === normalizedName
                ));
                if (duplicate) {
                    setFolderValidation('A folder with this name already exists here.');
                    return;
                }
                const siblings = folders.filter(folder => (folder.parentId || null) === parentId);
                const nextOrder = siblings.reduce((highest, folder) => {
                    const order = Number(folder.order);
                    return Number.isFinite(order) ? Math.max(highest, order) : highest;
                }, -1) + 1;
                const timestamp = new Date().toISOString();
                setFolders([...folders, {
                    id: makeId('folder'),
                    name,
                    parentId,
                    order: nextOrder,
                    createdAt: timestamp,
                    updatedAt: timestamp
                }]);
                closeFolderDialog();
                showFolderFeedback('Folder created.');
            };

            const handleMoveFolders = () => {
                const movingTopIds = getTopLevelFolderIds(folderDialog?.folderIds || []).filter(id => folderById.has(id));
                const targetParentId = folderDraft.parentId || null;
                if (targetParentId && !folderById.has(targetParentId)) return;
                const movingSubtreeIds = new Set();
                movingTopIds.forEach(folderId => getFolderAndDescendantIds(folderId, folders).forEach(id => movingSubtreeIds.add(id)));
                if (targetParentId && movingSubtreeIds.has(targetParentId)) return;
                const nextFolders = folders.map(folder => movingTopIds.includes(folder.id) ? { ...folder, parentId: targetParentId, updatedAt: new Date().toISOString() } : folder);
                setFolders(nextFolders);
                setWords(current => recategorizeWords(current, nextFolders, movingSubtreeIds));
                setSelectedFolderIds(new Set());
                closeFolderDialog();
            };

            const executeFolderDelete = () => {
                const summary = getDeleteSummary(folderDialog?.folderIds || []);
                const deleteIds = new Set(summary.ids);
                if (deleteIds.size === 0) return;
                setFolders(folders.filter(folder => !deleteIds.has(folder.id)));
                setWords(words.filter(word => !word.folderId || !deleteIds.has(word.folderId)));
                setSelectedFolderIds(new Set());
                setSelectedIds(new Set());
                if (currentFolderId && deleteIds.has(currentFolderId)) {
                    const nearestParent = folders.find(folder => folder.id === currentFolderId)?.parentId || null;
                    setCurrentFolderId(nearestParent && !deleteIds.has(nearestParent) ? nearestParent : null);
                    setViewAllDescendants(false);
                }
                closeFolderDialog();
            };

            const openCleanEmptyFolders = () => {
                setFolderDialog({ type: 'cleanup', folderIds: emptyLeafFolders.map(folder => folder.id) });
                setActiveFolderMenuId(null);
            };

            const toggleSelection = (id) => {
                if (editingId === id) return;
                const next = new Set(selectedIds);
                if (next.has(id)) next.delete(id); else next.add(id);
                setSelectedIds(next);
            };

            const handleSelectAll = () => {
                if (selectedIds.size === filtered.length && filtered.length > 0) {
                    setSelectedIds(new Set());
                } else {
                    setSelectedIds(new Set(filtered.map(w => w.id)));
                }
            };

            const executeBatchDelete = () => {
                setWords(words.filter(w => !selectedIds.has(w.id)));
                setSelectedIds(new Set());
                setShowBatchDeleteConfirm(false);
            };

            const dialogFolder = folderDialog?.folderId ? folderById.get(folderDialog.folderId) : null;
            const deleteSummary = (folderDialog?.type === 'delete' || folderDialog?.type === 'cleanup') ? getDeleteSummary(folderDialog.folderIds || []) : null;
            const movingFolderIds = folderDialog?.type === 'move' ? getTopLevelFolderIds(folderDialog.folderIds || []) : [];
            const movingSubtreeIds = new Set();
            movingFolderIds.forEach(folderId => getFolderAndDescendantIds(folderId, folders).forEach(id => movingSubtreeIds.add(id)));
            const validMoveOptions = folderMoveOptions.filter(option => !movingSubtreeIds.has(option.id));
            const moveTargetInvalid = folderDialog?.type === 'move' && folderDraft.parentId && movingSubtreeIds.has(folderDraft.parentId);
            const getWordLocationLabel = (word) => {
                if (!word.folderId) return !currentFolderId && search ? word.category || 'General' : '';
                if (!currentFolderId) return getFolderPath(word.folderId, folders) || word.category || 'General';
                const relativePath = getRelativeFolderPath(word.folderId, currentFolderId, folders);
                if (!relativePath) return '';
                return relativePath || word.category || '';
            };

            return (
                <div className="h-full flex flex-col p-6 max-w-4xl mx-auto w-full overflow-y-auto custom-scrollbar relative">
                    {folderFeedback && (
                        <div role="status" className="sticky top-0 z-[80] self-end mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-black text-emerald-700 shadow-lg">
                            {folderFeedback}
                        </div>
                    )}
                    {showBatchDeleteConfirm && (
                        <div className="absolute inset-0 z-[60] bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-8 animate-in fade-in rounded-2xl">
                            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
                                <AlertCircle size={32} className="text-red-500" />
                            </div>
                            <h3 className="text-2xl font-black text-gray-800 mb-2">Delete {selectedIds.size} Words?</h3>
                            <p className="text-gray-500 mb-6 text-center">This action cannot be undone. Are you sure you want to delete the selected words?</p>
                            <div className="flex gap-4 w-full max-w-sm">
                                <button onClick={() => setShowBatchDeleteConfirm(false)} className="flex-1 py-4 rounded-xl border-2 border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50 transition-colors">Cancel</button>
                                <button onClick={executeBatchDelete} className="flex-1 py-4 rounded-xl bg-red-500 text-white font-bold shadow-lg hover:bg-red-600 transition-colors">Delete</button>
                            </div>
                        </div>
                    )}
                    {folderDialog?.type === 'rename' && (
                        <div className="absolute inset-0 z-[70] bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-8 animate-in fade-in rounded-2xl">
                            <div className="w-full max-w-md bg-white border border-gray-100 rounded-2xl shadow-xl p-5">
                                <h3 className="text-2xl font-black text-gray-800 mb-2">Rename Folder</h3>
                                <p className="text-sm text-gray-500 font-bold mb-4">{getFolderPath(dialogFolder?.id, folders)}</p>
                                <input
                                    value={folderDraft.name}
                                    onChange={(e) => setFolderDraft(current => ({ ...current, name: e.target.value }))}
                                    className="w-full p-4 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none font-bold text-gray-800 mb-5"
                                    placeholder="Folder name"
                                    autoFocus
                                />
                                <div className="flex gap-3">
                                    <button onClick={closeFolderDialog} className="flex-1 py-3 rounded-xl border-2 border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50 transition-colors">Cancel</button>
                                    <button onClick={handleRenameFolder} disabled={!folderDraft.name.trim()} className="flex-1 py-3 rounded-xl bg-indigo-600 text-white font-bold shadow-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">Rename Folder</button>
                                </div>
                            </div>
                        </div>
                    )}
                    {folderDialog?.type === 'create' && (
                        <div className="absolute inset-0 z-[70] bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-8 animate-in fade-in rounded-2xl">
                            <form onSubmit={handleCreateFolder} className="w-full max-w-md bg-white border border-indigo-100 rounded-2xl shadow-xl p-5">
                                <div className="flex items-center gap-3 mb-5">
                                    <div className="w-11 h-11 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center"><Folder size={23} /></div>
                                    <h3 className="text-2xl font-black text-gray-800">Create New Folder</h3>
                                </div>
                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1" htmlFor="new-folder-name">Folder Name</label>
                                <input
                                    id="new-folder-name"
                                    value={folderDraft.name}
                                    onChange={(e) => { setFolderDraft(current => ({ ...current, name: e.target.value })); setFolderValidation(''); }}
                                    className="w-full p-4 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none font-bold text-gray-800 mb-4"
                                    placeholder="Folder name"
                                    autoFocus
                                />
                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1" htmlFor="new-folder-parent">Create inside</label>
                                <select
                                    id="new-folder-parent"
                                    value={folderDraft.parentId}
                                    onChange={(e) => { setFolderDraft(current => ({ ...current, parentId: e.target.value })); setFolderValidation(''); }}
                                    className="w-full p-4 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none font-bold text-gray-800 mb-3"
                                >
                                    <option value="">All Folders (root)</option>
                                    {folderMoveOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                                </select>
                                {folderValidation && <p role="alert" className="text-sm text-red-600 font-bold mb-3">{folderValidation}</p>}
                                <div className="flex gap-3 mt-5">
                                    <button type="button" onClick={closeFolderDialog} className="flex-1 py-3 rounded-xl border-2 border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50 transition-colors">Cancel</button>
                                    <button type="submit" className="flex-1 py-3 rounded-xl bg-indigo-600 text-white font-bold shadow-lg hover:bg-indigo-700 transition-colors">Create Folder</button>
                                </div>
                            </form>
                        </div>
                    )}
                    {folderDialog?.type === 'move' && (
                        <div className="absolute inset-0 z-[70] bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-8 animate-in fade-in rounded-2xl">
                            <div className="w-full max-w-md bg-white border border-gray-100 rounded-2xl shadow-xl p-5">
                                <h3 className="text-2xl font-black text-gray-800 mb-2">Move Folder</h3>
                                <p className="text-sm text-gray-500 font-bold mb-4">{movingFolderIds.length} folder{movingFolderIds.length === 1 ? '' : 's'} selected</p>
                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Move to</label>
                                <select
                                    value={folderDraft.parentId}
                                    onChange={(e) => setFolderDraft(current => ({ ...current, parentId: e.target.value }))}
                                    className="w-full p-4 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none font-bold text-gray-800 mb-3"
                                >
                                    <option value="">All Folders (root)</option>
                                    {validMoveOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                                </select>
                                {moveTargetInvalid && <p className="text-sm text-red-500 font-bold mb-3">A folder cannot be moved into itself or its own subfolder.</p>}
                                <div className="flex gap-3">
                                    <button onClick={closeFolderDialog} className="flex-1 py-3 rounded-xl border-2 border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50 transition-colors">Cancel</button>
                                    <button onClick={handleMoveFolders} disabled={movingFolderIds.length === 0 || moveTargetInvalid} className="flex-1 py-3 rounded-xl bg-indigo-600 text-white font-bold shadow-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">Move</button>
                                </div>
                            </div>
                        </div>
                    )}
                    {(folderDialog?.type === 'delete' || folderDialog?.type === 'cleanup') && (
                        <div className="absolute inset-0 z-[70] bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-8 animate-in fade-in rounded-2xl">
                            <div className="w-full max-w-md bg-white border border-red-100 rounded-2xl shadow-xl p-5">
                                <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mb-4">
                                    <AlertCircle size={28} className="text-red-500" />
                                </div>
                                <h3 className="text-2xl font-black text-gray-800 mb-2">
                                    {folderDialog.type === 'cleanup' ? 'Clean Up Empty Folders?' : `Delete "${deleteSummary?.folderCount === 1 ? folderById.get(deleteSummary.topIds[0])?.name || 'Folder' : `${deleteSummary?.folderCount || 0} Folders`}"?`}
                                </h3>
                                <p className="text-gray-500 mb-5">
                                    {folderDialog.type === 'cleanup'
                                        ? `This will delete ${deleteSummary?.folderCount || 0} empty folders. Folders with words or subfolders will not be deleted.`
                                        : `This will delete ${deleteSummary?.subfoldersCount || 0} subfolders and ${deleteSummary?.wordsCount || 0} vocabulary words.`}
                                </p>
                                <div className="flex gap-3">
                                    <button onClick={closeFolderDialog} className="flex-1 py-3 rounded-xl border-2 border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50 transition-colors">Cancel</button>
                                    <button onClick={executeFolderDelete} disabled={!deleteSummary || deleteSummary.ids.length === 0} className="flex-1 py-3 rounded-xl bg-red-500 text-white font-bold shadow-lg hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                                        {folderDialog.type === 'cleanup' ? 'Delete Empty Folders' : 'Delete Folder & Contents'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                    {pendingImport && (
                        <div className="absolute inset-0 z-50 bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-8 animate-in fade-in rounded-2xl">
                            <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mb-4">
                                <Upload size={32} className="text-indigo-600" />
                            </div>
                            <h3 className="text-2xl font-black text-gray-800 mb-2">Import Backup</h3>
                            <p className="text-gray-500 mb-3 text-center">Found {pendingImportSummary?.total || pendingImport.length} words in the backup file.</p>
                            <div className="grid grid-cols-2 gap-2 w-full max-w-sm mb-5 text-sm">
                                <div className="bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-xl px-3 py-2 font-black text-center">{pendingImportSummary?.fresh || 0} new</div>
                                <div className="bg-amber-50 text-amber-700 border border-amber-100 rounded-xl px-3 py-2 font-black text-center">{pendingImportSummary?.existing || 0} existing</div>
                            </div>
                            <div className="flex flex-col gap-3 w-full max-w-sm">
                                <button onClick={() => handleImportAction('skip')} className="w-full py-4 rounded-xl bg-indigo-600 text-white font-bold shadow-lg hover:bg-indigo-700 transition-colors">
                                    Skip Existing
                                </button>
                                <button onClick={() => handleImportAction('update')} className="w-full py-4 rounded-xl border-2 border-amber-200 bg-amber-50 text-amber-700 font-bold hover:bg-amber-100 transition-colors">
                                    Update Existing
                                </button>
                                <button onClick={() => handleImportAction('keep')} className="w-full py-4 rounded-xl border-2 border-indigo-100 bg-indigo-50 text-indigo-600 font-bold hover:bg-indigo-100 transition-colors">
                                    Keep Both
                                </button>
                                <button onClick={() => handleImportAction('replace')} className="w-full py-4 rounded-xl border-2 border-red-200 bg-red-50 text-red-600 font-bold hover:bg-red-100 transition-colors">
                                    Replace Existing List
                                </button>
                                <button onClick={() => setPendingImport(null)} className="w-full py-4 rounded-xl border-2 border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50 mt-2 transition-colors">
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4 shrink-0">
                        <h2 className="text-3xl font-black text-gray-800">Vocabulary List</h2>
                        <div className="flex gap-2 w-full sm:w-auto flex-wrap">
                            <input type="file" accept=".json" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                            <button onClick={openCreateFolder} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 border-2 border-indigo-600 text-white rounded-xl font-bold shadow-sm hover:bg-indigo-700 hover:border-indigo-700 transition-colors">
                                <Plus size={20} /> New Folder
                            </button>
                            <button onClick={() => { setManageFoldersMode(value => !value); setSelectedFolderIds(new Set()); setActiveFolderMenuId(null); }} className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-bold transition-colors border-2 ${manageFoldersMode ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-100 text-gray-600 hover:bg-indigo-50 hover:text-indigo-600'}`}>
                                {manageFoldersMode ? <CheckSquare size={20} /> : <Folder size={20} />} Manage Folders
                            </button>
                            <button onClick={() => fileInputRef.current.click()} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-white border-2 border-indigo-100 text-indigo-600 rounded-xl font-bold hover:bg-indigo-50 transition-colors">
                                <Upload size={20} /> Import
                            </button>
                            <button onClick={handleDownload} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-white border-2 border-emerald-100 text-emerald-600 rounded-xl font-bold hover:bg-emerald-50 transition-colors">
                                <Download size={20} /> Export
                            </button>
                        </div>
                    </div>

                    <div className="relative mb-6 shrink-0">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                        <input value={search} onChange={e => { setSearch(e.target.value); setSelectedIds(new Set()); setSelectedFolderIds(new Set()); }} className="w-full pl-12 pr-4 py-4 bg-white border-2 border-transparent focus:border-indigo-500 rounded-2xl outline-none shadow-sm transition-colors" placeholder={currentFolderId ? `Search inside ${currentFolder?.name || 'folder'}...` : 'Search all words or characters...'} />
                    </div>

                    <div className="mb-4 shrink-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-bold mb-3">
                            <button onClick={() => goToFolder(null)} className={`px-3 py-2 rounded-xl ${!currentFolderId ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-600 border border-indigo-100'}`}>All Folders</button>
                            {breadcrumb.map(folder => (
                                <React.Fragment key={folder.id}>
                                    <span className="text-gray-300">›</span>
                                    <button onClick={() => goToFolder(folder.id)} className="px-3 py-2 rounded-xl bg-white text-indigo-600 border border-indigo-100 hover:bg-indigo-50">{folder.name}</button>
                                </React.Fragment>
                            ))}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                 <p className="text-sm font-black text-gray-700">{folderPathLabel}</p>
                                 <p className="text-xs text-gray-400 font-bold">
                                     {folderSummaryLabel}
                                 </p>
                             </div>
                             <div className="flex flex-wrap gap-2">
                                {currentFolderId && currentFolderTotalWords > 0 && (
                                    <button onClick={() => copyShareLink(currentFolderId)} className="px-3 py-2 rounded-xl bg-cyan-50 border border-cyan-100 text-cyan-700 font-bold hover:bg-cyan-100 flex items-center gap-2">
                                        <Copy size={16} /> Copy Share Link
                                    </button>
                                )}
                                {currentFolderId && (
                                    <button onClick={() => goToFolder(currentFolder?.parentId || null)} className="px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-600 font-bold hover:bg-indigo-50 hover:text-indigo-600 flex items-center gap-2">
                                        <ChevronLeft size={18} /> Back
                                    </button>
                                )}
                                 {currentFolderId && subtreeWordCount(currentFolderId) !== directWordCount(currentFolderId) && (
                                     <button onClick={() => setViewAllDescendants(value => !value)} className={`px-3 py-2 rounded-xl font-bold ${viewAllDescendants ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-600 border border-indigo-100'}`}>
                                         {viewAllDescendants ? 'Show Direct Words' : `View All ${subtreeWordCount(currentFolderId)} Words`}
                                     </button>
                                 )}
                                  {manageFoldersMode && <button onClick={openCleanEmptyFolders} disabled={emptyLeafFolders.length === 0} className="px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-600 font-bold hover:bg-red-50 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2">
                                     <Trash2 size={16} /> Clean Up Empty Folders
                                  </button>}
                             </div>
                         </div>
                     </div>

                     {manageFoldersMode && selectedFolderIds.size > 0 && (
                         <div className="flex justify-between items-center mb-4 bg-indigo-50 p-3 rounded-xl border border-indigo-100 shadow-sm shrink-0 flex-wrap gap-2">
                             <span className="text-sm text-indigo-700 font-black">{selectedFolderIds.size} folders selected</span>
                             <div className="flex gap-2">
                                 <button onClick={openBulkMoveFolders} className="px-4 py-2 rounded-lg bg-white border border-indigo-100 text-indigo-600 font-bold hover:bg-indigo-100 transition-colors">Move</button>
                                 <button onClick={openBulkDeleteFolders} className="px-4 py-2 rounded-lg bg-red-50 border border-red-100 text-red-600 font-bold hover:bg-red-100 transition-colors">Delete</button>
                             </div>
                         </div>
                     )}

                     {!search && childFolders.length > 0 && (
                         <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                             {childFolders.map(folder => {
                                 const totalWords = subtreeWordCount(folder.id);
                                 const subfolders = childFolderCount(folder.id);
                                 const folderSelected = selectedFolderIds.has(folder.id);
                                 return (
                                     <div key={folder.id} onClick={() => manageFoldersMode ? toggleFolderSelection(folder.id) : openFolder(folder.id)} className={`p-4 bg-white rounded-2xl border shadow-sm cursor-pointer group hover:border-indigo-200 transition-colors relative ${folderSelected ? 'border-indigo-300 ring-1 ring-indigo-300 bg-indigo-50/50' : 'border-gray-100'}`}>
                                         <div>
                                             <div className="flex items-start justify-between gap-3">
                                                 <div className="flex items-start gap-3 min-w-0">
                                                     {manageFoldersMode && (
                                                         <button onClick={(e) => { e.stopPropagation(); toggleFolderSelection(folder.id); }} className="mt-1 text-indigo-600 shrink-0" title="Select folder">
                                                             {folderSelected ? <CheckSquare size={24} /> : <Square size={24} />}
                                                         </button>
                                                     )}
                                                     <Folder size={28} className="text-indigo-400 shrink-0 mt-1" />
                                                     <div className="min-w-0">
                                                         <h3 className="text-lg font-black text-gray-800 truncate group-hover:text-indigo-600">{folder.name}</h3>
                                                         <p className="text-sm text-gray-400 font-bold">{totalWords} words · {subfolders} subfolders</p>
                                                     </div>
                                                 </div>
                                                 <div className="flex items-start gap-1 shrink-0">
                                                     <div className="relative">
                                                         <button onClick={(e) => { e.stopPropagation(); setActiveFolderMenuId(activeFolderMenuId === folder.id ? null : folder.id); }} className="w-9 h-9 rounded-lg bg-gray-50 text-gray-500 hover:bg-indigo-50 hover:text-indigo-600 font-black" title="Folder actions">⋯</button>
                                                         {activeFolderMenuId === folder.id && (
                                                             <div className="absolute right-0 top-10 z-20 w-44 bg-white border border-gray-100 rounded-xl shadow-xl p-2">
                                                                 <button onClick={(e) => { e.stopPropagation(); openRenameFolder(folder); }} className="w-full text-left px-3 py-2 rounded-lg text-sm font-bold text-gray-700 hover:bg-indigo-50 hover:text-indigo-600">Rename Folder</button>
                                                                 <button onClick={(e) => { e.stopPropagation(); openMoveFolder(folder); }} className="w-full text-left px-3 py-2 rounded-lg text-sm font-bold text-gray-700 hover:bg-indigo-50 hover:text-indigo-600">Move Folder</button>
                                                                 {totalWords > 0 && <button onClick={(e) => { e.stopPropagation(); copyShareLink(folder.id); setActiveFolderMenuId(null); }} className="w-full text-left px-3 py-2 rounded-lg text-sm font-bold text-cyan-700 hover:bg-cyan-50">Copy Share Link</button>}
                                                                 <button onClick={(e) => { e.stopPropagation(); openDeleteFolder(folder); }} className="w-full text-left px-3 py-2 rounded-lg text-sm font-bold text-red-600 hover:bg-red-50">Delete Folder</button>
                                                             </div>
                                                         )}
                                                     </div>
                                                     <ChevronRight size={22} className="text-gray-300 group-hover:text-indigo-500 shrink-0 mt-2" />
                                                 </div>
                                             </div>
                                         </div>
                                         <div className="flex flex-wrap gap-2 mt-3">
                                             <button onClick={(e) => { e.stopPropagation(); openFolder(folder.id); }} className="px-3 py-2 rounded-lg bg-indigo-50 text-indigo-600 font-bold text-sm hover:bg-indigo-100">Open Folder</button>
                                            {totalWords > 0 && <button onClick={(e) => { e.stopPropagation(); viewAllFolderWords(folder.id); }} className="px-3 py-2 rounded-lg bg-white border border-indigo-100 text-indigo-600 font-bold text-sm hover:bg-indigo-50">View All {totalWords} Words</button>}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <div className="flex justify-between items-center mb-4 bg-white p-3 rounded-xl border border-gray-100 shadow-sm shrink-0 flex-wrap gap-2">
                        <div className="flex items-center gap-4">
                            <button onClick={handleSelectAll} className="flex items-center gap-2 text-gray-600 font-bold hover:text-indigo-600 transition-colors ml-2">
                                {selectedIds.size === filtered.length && filtered.length > 0 ? <CheckSquare className="text-indigo-600" size={20} /> : <Square className="text-gray-400" size={20} />}
                                Select All
                            </button>
                            <span className="text-sm text-gray-400 font-bold">{filtered.length} words shown</span>
                        </div>
                        {selectedIds.size > 0 && (
                            <button onClick={() => setShowBatchDeleteConfirm(true)} className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 rounded-lg font-bold hover:bg-red-100 transition-colors text-sm border border-red-100">
                                <Trash2 size={16} /> Delete Selected ({selectedIds.size})
                            </button>
                        )}
                    </div>
                    
                    <div className="space-y-2 pb-safe">
                        {filtered.length === 0 ? (
                            <div className="text-center text-gray-400 py-10 font-bold">No words found.</div>
                        ) : (
                            filtered.map(w => {
                                const locationLabel = getWordLocationLabel(w);
                                return (
                                <div key={w.id} onClick={() => toggleSelection(w.id)} className={`p-4 bg-white rounded-2xl border group transition-colors ${editingId === w.id ? 'border-indigo-300 ring-1 ring-indigo-300' : `cursor-pointer ${selectedIds.has(w.id) ? 'border-indigo-300 ring-1 ring-indigo-300 bg-indigo-50/50' : 'hover:border-indigo-200'}`}`}>
                                    {editingId === w.id ? (
                                        <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">English</label>
                                                    <input
                                                        value={editDraft.word}
                                                        onChange={(e) => updateEditDraft('word', e.target.value)}
                                                        className="w-full p-3 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none font-bold text-gray-800"
                                                        placeholder="Word"
                                                        autoFocus
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Pronunciation / Reading</label>
                                                    <input
                                                        value={editDraft.pronunciation}
                                                        onChange={(e) => updateEditDraft('pronunciation', e.target.value)}
                                                        className="w-full p-3 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none text-gray-700"
                                                        placeholder="Optional"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Mandarin / Answer</label>
                                                    <input
                                                        value={editDraft.mandarin}
                                                        onChange={(e) => updateEditDraft('mandarin', e.target.value)}
                                                        className="w-full p-3 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none text-gray-700"
                                                        placeholder="苹果"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Folder</label>
                                                    <input
                                                        value={editDraft.category}
                                                        onChange={(e) => updateEditDraft('category', e.target.value)}
                                                        list="vocab-categories"
                                                        className="w-full p-3 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none text-gray-700"
                                                        placeholder="General"
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Meaning / Description</label>
                                                <input
                                                    value={editDraft.meaning}
                                                    onChange={(e) => updateEditDraft('meaning', e.target.value)}
                                                    className="w-full p-3 bg-gray-50 rounded-xl border-2 border-transparent focus:border-indigo-500 outline-none text-gray-700"
                                                    placeholder="Optional description, e.g. red fruit"
                                                />
                                            </div>
                                            <div className="flex justify-end gap-2">
                                                <button onClick={cancelEdit} className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-600 rounded-lg font-bold hover:bg-gray-200 transition-colors">
                                                    <X size={16} /> Cancel
                                                </button>
                                                <button
                                                    onClick={() => saveEdit(w.id)}
                                                    disabled={!editDraft.word.trim() || !editDraft.mandarin.trim()}
                                                    className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                                >
                                                    <Save size={16} /> Save
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                                            <div className="flex items-start gap-4 min-w-0 flex-1">
                                                {selectedIds.has(w.id) ? <CheckSquare className="text-indigo-600 shrink-0" size={24} /> : <Square className="text-gray-300 shrink-0" size={24} />}
                                                <div className="w-10 h-10 bg-indigo-50 text-indigo-500 rounded-full flex items-center justify-center font-bold shrink-0">{(w.word || '?')[0].toUpperCase()}</div>
                                                <div className="min-w-0 flex-1">
                                                    <h3 className="font-black text-xl text-gray-900 leading-snug break-words">{w.word}</h3>
                                                    {w.meaning && <p className="text-sm text-gray-600 mt-1 leading-relaxed break-words">{w.meaning}</p>}
                                                    <p className="text-sm text-gray-500 mt-1 leading-relaxed break-words">{w.mandarin || 'No Mandarin meaning'}</p>
                                                    {w.pronunciation && <p className="text-xs text-gray-300 mt-1 break-words">/{w.pronunciation}/</p>}
                                                    {locationLabel && <p className="inline-flex max-w-full mt-3 px-2 py-1 bg-gray-50 text-gray-400 rounded-lg text-xs font-bold leading-snug break-words">{locationLabel}</p>}
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-end gap-2 shrink-0 border-t border-gray-100 pt-3 sm:border-t-0 sm:pt-0">
                                                <button onClick={(e) => { e.stopPropagation(); startEdit(w); }} className="flex items-center gap-2 px-3 py-2 text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-all shrink-0 font-bold text-sm" title="Edit word">
                                                    <Edit2 size={18}/> Edit
                                                </button>
                                                <button onClick={(e) => { e.stopPropagation(); deleteWord(w.id); }} className="flex items-center gap-2 px-3 py-2 text-red-500 bg-red-50 hover:bg-red-100 rounded-lg transition-all shrink-0 font-bold text-sm" title="Delete word">
                                                    <Trash2 size={18}/> Delete
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                                );
                            })
                        )}
                    </div>
                    <datalist id="vocab-categories">
                        {editCategoryOptions.map(c => <option key={c} value={c} />)}
                    </datalist>
                    {shareFeedback && <div className="absolute bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-xl bg-gray-900 px-4 py-3 text-sm font-black text-white shadow-xl">{shareFeedback}</div>}
                </div>
            );
        }

        function App() {
          const readStoredArray = (key) => {
            try {
              const parsed = JSON.parse(localStorage.getItem(key) || '[]');
              return Array.isArray(parsed) ? parsed : [];
            } catch (error) {
              console.warn(`Unable to read ${key}.`, error);
              return [];
            }
          };
          const readCloudCache = () => {
            try {
              const parsed = JSON.parse(localStorage.getItem('en_vocab_cloud_cache') || 'null');
              return parsed && Array.isArray(parsed.words) && Array.isArray(parsed.folders) ? parsed : null;
            } catch (error) {
              return null;
            }
          };
          const initialLibraryRef = useRef(null);
          if (!initialLibraryRef.current) {
            const legacy = { words: readStoredArray('en_vocab_master_data'), folders: readStoredArray('en_vocab_master_folders') };
            initialLibraryRef.current = isSupabaseConfigured ? (readCloudCache() || { words: [], folders: [] }) : legacy;
          }

          const [playerProfile, setPlayerProfile] = useState(null);
          const [identityStatus, setIdentityStatus] = useState(isSupabaseConfigured ? 'loading' : 'unavailable');
          const [identityMessage, setIdentityMessage] = useState('');
          const [showPlayerProfile, setShowPlayerProfile] = useState(false);
          const [xpSummary, setXpSummary] = useState(null);
          const [xpSummaryError, setXpSummaryError] = useState('');
          const identityStatusRef = useRef(identityStatus);
          identityStatusRef.current = identityStatus;
          const [activeTab, setActiveTab] = useState('study');
          const [gameHubRequestVersion, setGameHubRequestVersion] = useState(0);
          const [pendingTab, setPendingTab] = useState(null);
          const [isCurrentTabDirty, setIsCurrentTabDirty] = useState(false);
          const [words, setWordsState] = useState(initialLibraryRef.current.words);
          const [folders, setFoldersState] = useState(initialLibraryRef.current.folders);
          const [cloudStatus, setCloudStatus] = useState(isSupabaseConfigured ? 'loading' : 'unconfigured');
          const [cloudMessage, setCloudMessage] = useState('');
          const [cloudReady, setCloudReady] = useState(!isSupabaseConfigured);
          const [session, setSession] = useState(null);
          const [isTeacher, setIsTeacher] = useState(false);
          const username = playerProfile?.display_name || (isTeacher ? 'Teacher' : 'Student');
          const [showTeacherLogin, setShowTeacherLogin] = useState(false);
          const [migrationDialog, setMigrationDialog] = useState(null);
          const [migrationMessage, setMigrationMessage] = useState('');
          const [syncNonce, setSyncNonce] = useState(0);
          const pendingCloudWriteRef = useRef(false);
          const changeVersionRef = useRef(0);
          const cloudSyncQueueRef = useRef(Promise.resolve());
          const identityRequestRef = useRef(0);
          const identityCreationRef = useRef(false);
          const resolvedAuthUserIdRef = useRef(null);
          const latestLibraryRef = useRef({ words, folders });
          latestLibraryRef.current = { words, folders };

          const setWords = useCallback((value) => {
            pendingCloudWriteRef.current = true;
            changeVersionRef.current += 1;
            setWordsState(value);
          }, []);

          const setFolders = useCallback((value) => {
            pendingCloudWriteRef.current = true;
            changeVersionRef.current += 1;
            setFoldersState(value);
          }, []);

          const reloadCloudLibrary = useCallback(async () => {
            if (!isSupabaseConfigured) return;
            setCloudStatus('loading');
            setCloudMessage('Loading the shared library…');
            try {
              const library = await loadCloudLibrary();
              pendingCloudWriteRef.current = false;
              setWordsState(library.words);
              setFoldersState(library.folders);
              localStorage.setItem('en_vocab_cloud_cache', JSON.stringify(library));
              setCloudStatus('ready');
              setCloudMessage('Shared library is up to date.');
            } catch (error) {
              const cached = readCloudCache();
              if (cached) {
                setWordsState(cached.words);
                setFoldersState(cached.folders);
                setCloudMessage(`Cloud unavailable. Showing the last downloaded library. ${error.message}`);
              } else {
                setWordsState([]);
                setFoldersState([]);
                setCloudMessage(`Cloud library could not be loaded. ${error.message}`);
              }
              setCloudStatus('error');
            } finally {
              setCloudReady(true);
            }
          }, []);

          const applySession = useCallback(async (nextSession) => {
            const request = ++identityRequestRef.current;
            setIdentityStatus('loading');
            setSession(nextSession || null);
            try {
              if (nextSession?.user) {
                const allowed = await isAllowlistedTeacher(nextSession.user.id);
                if (request !== identityRequestRef.current) return false;
                if (allowed) {
                  resolvedAuthUserIdRef.current = nextSession.user.id;
                  setIsTeacher(true);
                  setPlayerProfile(null);
                  setIdentityStatus('teacher');
                  setIdentityMessage('');
                  return true;
                }
                if (isAnonymousPlayerSession(nextSession)) {
                  setCloudMessage(message => message === 'This account is signed in but is not in the teacher allowlist.' ? '' : message);
                } else {
                  setCloudMessage('This account is signed in but is not in the teacher allowlist.');
                }
              }
              if (request !== identityRequestRef.current) return false;
              setIsTeacher(false);
              const readiness = await checkPlayerIdentityAvailability();
              if (request !== identityRequestRef.current) return false;
              if (!readiness.available) {
                resolvedAuthUserIdRef.current = nextSession?.user?.id || null;
                setPlayerProfile(null);
                setIdentityMessage(readiness.reason);
                setIdentityStatus('unavailable');
                return false;
              }
              if (isAnonymousPlayerSession(nextSession)) {
                const profile = await loadPlayerProfile(nextSession.user.id);
                if (request !== identityRequestRef.current) return false;
                if (playerSessionRoute({ session: nextSession, isTeacher: false, profile, identityAvailable: true }) === 'player') {
                  resolvedAuthUserIdRef.current = nextSession.user.id;
                  setPlayerProfile(profile);
                  setIdentityMessage('');
                  setIdentityStatus('player');
                  void touchPlayerLastSeen().catch(() => undefined);
                  return false;
                }
              }
              setPlayerProfile(null);
              resolvedAuthUserIdRef.current = nextSession?.user?.id || null;
              setIdentityMessage('');
              setIdentityStatus('onboarding');
              return false;
            } catch (error) {
              if (request === identityRequestRef.current) {
                setIsTeacher(false);
                setPlayerProfile(null);
                setIdentityMessage(error.message || 'Could not load player identity.');
                setIdentityStatus('error');
              }
              return false;
            }
          }, []);

          useEffect(() => {
            if (!isSupabaseConfigured) return undefined;
            reloadCloudLibrary();
            getCurrentSession().then(applySession).catch(error => {
              setIdentityMessage(error.message);
              setIdentityStatus('error');
            });
            return onAuthChange((nextSession, event) => {
              if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
              window.setTimeout(() => {
                if (identityCreationRef.current) return;
                if (resolvedAuthUserIdRef.current === (nextSession?.user?.id || null) &&
                    (identityStatusRef.current === 'teacher' || identityStatusRef.current === 'player')) return;
                void applySession(nextSession);
              }, 0);
            });
          }, [applySession, reloadCloudLibrary]);

          useEffect(() => {
            const playerId = playerProfile?.user_id;
            if (!playerId) return undefined;
            const retry = () => { void flushPendingLearningAttempts(playerId).catch(() => undefined); };
            retry();
            window.addEventListener('online', retry);
            const interval = window.setInterval(retry, 60000);
            return () => { window.removeEventListener('online', retry); window.clearInterval(interval); };
          }, [playerProfile?.user_id]);

          useEffect(() => {
            const playerId = playerProfile?.user_id;
            if (!showPlayerProfile || !playerId) return undefined;
            let active = true;
            const refresh = () => {
              void getMyXpSummary(playerId).then(summary => {
                if (active) { setXpSummary(summary); setXpSummaryError(''); }
              }).catch(error => {
                if (active) { setXpSummary(null); setXpSummaryError(error.message); }
              });
            };
            setXpSummary(null);
            setXpSummaryError('');
            refresh();
            window.addEventListener('vocabmaster-xp-updated', refresh);
            return () => {
              active = false;
              window.removeEventListener('vocabmaster-xp-updated', refresh);
            };
          }, [showPlayerProfile, playerProfile?.user_id]);

          useEffect(() => {
            try {
              if (isSupabaseConfigured && cloudReady) localStorage.setItem('en_vocab_cloud_cache', JSON.stringify({ words, folders }));
              if (!isSupabaseConfigured) {
                localStorage.setItem('en_vocab_master_data', JSON.stringify(words));
                localStorage.setItem('en_vocab_master_folders', JSON.stringify(folders));
              }
            } catch (error) { console.warn('Unable to cache vocabulary data.', error); }
          }, [words, folders, cloudReady]);

          useEffect(() => {
            if (!isSupabaseConfigured || !cloudReady || !isTeacher || !pendingCloudWriteRef.current) return undefined;
            const version = changeVersionRef.current;
            setCloudStatus('saving');
            setCloudMessage('Saving changes to the shared library…');
            const timer = window.setTimeout(() => {
              const snapshot = latestLibraryRef.current;
              cloudSyncQueueRef.current = cloudSyncQueueRef.current
                .catch(() => undefined)
                .then(() => syncCloudLibrary(snapshot))
                .then((result) => {
                  if (version === changeVersionRef.current) pendingCloudWriteRef.current = false;
                  setCloudStatus('ready');
                  setCloudMessage(`Saved ${result.folderCount} folders and ${result.wordCount} words to the cloud.`);
                })
                .catch((error) => {
                  setCloudStatus('error');
                  setCloudMessage(`Your on-screen change has not reached the cloud. ${error.message}`);
                });
            }, 450);
            return () => window.clearTimeout(timer);
          }, [words, folders, isTeacher, cloudReady, syncNonce]);

          useEffect(() => {
            if (isSupabaseConfigured) return;
            if (!words.length) return;
            const needsMigration = words.some(word => !word.folderId) || !folders.length;
            if (!needsMigration) return;
            const migrated = buildLegacyFolders(words, folders);
            const changedFolders = migrated.folders.length !== folders.length;
            const changedWords = migrated.words.some((word, index) => word.folderId !== words[index]?.folderId);
            if (changedFolders) setFolders(migrated.folders);
            if (changedWords) setWords(migrated.words);
          }, [words, folders]);

          const sharedFolderParam = useMemo(() => {
            const requestedId = new URLSearchParams(window.location.search).get('folder');
            return requestedId && folders.some(folder => String(folder.id) === requestedId) ? requestedId : null;
          }, [folders]);

          const prepareLocalMigration = () => {
            let localWords = readStoredArray('en_vocab_master_data').map(item => ({ ...item, id: item.id ?? makeId('word') }));
            let localFolders = readStoredArray('en_vocab_master_folders').map(item => ({ ...item, id: item.id ?? makeId('folder') }));
            if (localWords.some(item => !item.folderId) || !localFolders.length) {
              const migrated = buildLegacyFolders(localWords, localFolders);
              localWords = migrated.words;
              localFolders = migrated.folders;
            }
            const library = { words: localWords, folders: localFolders };
            const errors = validateLibrary(library);
            if (errors.length) {
              setMigrationMessage(`Local library cannot be published yet: ${errors.slice(0, 5).join(' ')}`);
              return;
            }
            if (!localWords.length && !localFolders.length) {
              setMigrationMessage('No existing local vocabulary was found in this browser. Nothing was uploaded.');
              return;
            }
            setMigrationMessage('');
            setMigrationDialog({ library, publishing: false, error: '' });
          };

          const publishLocalLibrary = async () => {
            if (!migrationDialog?.library) return;
            setMigrationDialog(current => ({ ...current, publishing: true, error: '' }));
            try {
              const result = await syncCloudLibrary(migrationDialog.library);
              pendingCloudWriteRef.current = false;
              setWordsState(migrationDialog.library.words);
              setFoldersState(migrationDialog.library.folders);
              localStorage.setItem('en_vocab_cloud_cache', JSON.stringify(migrationDialog.library));
              setMigrationDialog(null);
              setCloudStatus('ready');
              setCloudMessage(`Published ${result.folderCount} folders and ${result.wordCount} words from this browser.`);
            } catch (error) {
              setMigrationDialog(current => ({ ...current, publishing: false, error: error.message }));
            }
          };

          const handleTeacherSignOut = async () => {
            try {
              if (pendingCloudWriteRef.current) {
                setCloudStatus('saving');
                setCloudMessage('Saving changes before signing out…');
                await syncCloudLibrary(latestLibraryRef.current);
                pendingCloudWriteRef.current = false;
              }
              await signOutTeacher();
              await applySession(null);
              if (activeTab === 'add' || activeTab === 'list' || activeTab === 'students') setActiveTab('study');
              setCloudMessage('Signed out.');
            } catch (error) {
              setCloudStatus('error');
              setCloudMessage(error.message);
            }
          };

          const TeacherAccessButton = ({ mobile = false }) => (
            isTeacher ? (
              <button type="button" onClick={handleTeacherSignOut} className={`${mobile ? 'px-3 py-1.5 text-xs' : 'mt-2 w-full px-4 py-3'} flex items-center justify-center gap-2 rounded-2xl bg-white/15 font-black text-white hover:bg-white/25`} title={session?.user?.email || 'Teacher'}><LogOut size={mobile ? 15 : 18} /> Sign Out</button>
            ) : (
              <button type="button" onClick={() => isSupabaseConfigured ? setShowTeacherLogin(true) : setCloudMessage('Add the Supabase environment values and rebuild before teacher login can be used.')} className={`${mobile ? 'px-3 py-1.5 text-xs' : 'mt-2 w-full px-4 py-3'} flex items-center justify-center gap-2 rounded-2xl bg-white/15 font-black text-white hover:bg-white/25`}><LogIn size={mobile ? 15 : 18} /> Teacher Login</button>
            )
          );

          const PlayerIdentityButton = ({ mobile = false }) => (
            <button
              type="button"
              onClick={() => playerProfile && setShowPlayerProfile(true)}
              disabled={!playerProfile}
              className={`${mobile ? 'text-xs bg-indigo-500 text-white px-3 py-1.5 rounded-full' : 'mt-5 w-full bg-white/15 hover:bg-white/25 text-white px-4 py-3 rounded-2xl'} font-black flex items-center justify-center gap-2 transition-colors`}
              title={playerProfile ? 'View player profile' : isTeacher ? 'Teacher account' : 'Player profile unavailable'}
            >
              <UserRound size={mobile ? 14 : 19} />
              <span className="truncate max-w-[130px]">{username || 'Student'}</span>
            </button>
          );

          const NavButton = ({ id, icon: Icon, label }) => (
            <button
              onClick={() => {
                  if (id === 'adventure' && activeTab === 'adventure') {
                      setGameHubRequestVersion(value => value + 1);
                      return;
                  }
                  if (activeTab !== id) {
                      if (isCurrentTabDirty) {
                          setPendingTab(id);
                      } else {
                          setActiveTab(id);
                      }
                  }
              }}
              className={`flex flex-col md:flex-row items-center justify-center md:justify-start p-3 md:py-4 md:px-6 flex-1 md:flex-none transition-all ${
                activeTab === id ? 'text-indigo-600 bg-indigo-50 md:border-l-4 border-indigo-600 font-black' : 'text-gray-400 hover:bg-gray-100'
              }`}
            >
              <Icon size={24} className="mb-1 md:mb-0 md:mr-4" />
              <span className="text-[10px] md:text-base uppercase tracking-wider">{label}</span>
            </button>
          );

          const createPlayer = async (name) => {
            identityCreationRef.current = true;
            try {
              const result = await createAnonymousPlayer(name);
              ++identityRequestRef.current;
              resolvedAuthUserIdRef.current = result.session.user.id;
              setSession(result.session);
              setIsTeacher(false);
              setPlayerProfile(result.profile);
              setIdentityMessage('');
              setIdentityStatus('player');
            } catch (error) {
              const currentSession = await getCurrentSession().catch(() => null);
              setSession(currentSession);
              throw error;
            } finally {
              identityCreationRef.current = false;
            }
          };

          const confirmPlayerForm = async (formLevel) => {
            const updated = await requestPlayerForm(formLevel);
            if (updated?.user_id !== playerProfile?.user_id) throw new Error('The saved Form did not match your player session.');
            setPlayerProfile(updated);
          };

          const teacherLogin = (
            showTeacherLogin && <TeacherLogin hasAnonymousPlayer={isAnonymousPlayerSession(session)} onClose={() => setShowTeacherLogin(false)} onSignedIn={async (nextSession) => {
              const allowed = await isAllowlistedTeacher(nextSession?.user?.id);
              if (!allowed) throw new Error('This account is not in the teacher allowlist.');
              void applySession(nextSession);
              setShowTeacherLogin(false);
            }} />
          );

          if (identityStatus === 'loading') return (
            <main className="flex min-h-[100dvh] items-center justify-center bg-indigo-50 p-6 text-center">
              <div><RotateCw size={44} className="mx-auto mb-5 animate-spin text-indigo-500" /><h1 className="text-2xl font-black text-gray-800">Opening Vocab Master</h1><p className="mt-2 text-sm text-gray-500">Checking your player session…</p></div>
            </main>
          );
          if (identityStatus === 'error') return (
            <main className="flex min-h-[100dvh] items-center justify-center bg-indigo-50 p-4">
              <div className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-xl"><AlertCircle size={42} className="mx-auto mb-4 text-amber-500" /><h1 className="text-2xl font-black">Could not open player identity</h1><p role="alert" className="my-4 text-sm text-gray-600">{identityMessage}</p><button onClick={() => { getCurrentSession().then(applySession).catch(error => setIdentityMessage(error.message)); }} className="w-full rounded-2xl bg-indigo-600 py-4 font-black text-white">Retry</button><button onClick={() => setShowTeacherLogin(true)} className="mt-3 w-full rounded-2xl py-3 font-bold text-indigo-600">Teacher Login</button></div>
              {teacherLogin}
            </main>
          );
          if (identityStatus === 'onboarding') return (
            <div className="relative min-h-[100dvh]"><PlayerOnboarding onCreate={createPlayer} onTeacherLogin={() => setShowTeacherLogin(true)} blockedByAccount={Boolean(session?.user && !isAnonymousPlayerSession(session))} onSwitchToStudent={async () => { try { await signOutTeacher(); await applySession(null); } catch (error) { setIdentityMessage(error.message); setIdentityStatus('error'); } }} />{teacherLogin}</div>
          );
          if (identityStatus === 'player' && playerProfile && (!playerProfile.form_status || ['unassigned', 'rejected'].includes(playerProfile.form_status))) return (
            <div className="relative min-h-[100dvh]"><FormSelection playerName={playerProfile.display_name}
              onConfirm={confirmPlayerForm} onTeacherLogin={() => setShowTeacherLogin(true)} />{teacherLogin}</div>
          );

          return (
            <div className="app-shell h-[100dvh] w-full flex flex-col md:flex-row overflow-hidden bg-gray-50">
              <aside className="hidden md:flex flex-col w-72 bg-white border-r shadow-xl z-20 shrink-0">
                <div className="p-8 bg-indigo-600 text-white text-center">
                  <Languages size={40} className="mx-auto mb-4" />
                  <h1 className="text-xl font-black leading-tight uppercase tracking-tighter">Vocab Master</h1>
                  <PlayerIdentityButton />
                  <TeacherAccessButton />
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                  <NavButton id="study" icon={BookOpen} label="Flashcards" />
                  <NavButton id="quiz" icon={Brain} label="Quiz" />
                  <NavButton id="spelling" icon={Keyboard} label="Spelling Practice" />
                  <NavButton id="adventure" icon={Zap} label="Games" />
                  {isTeacher && <><div className="h-px bg-gray-100 my-4"></div><NavButton id="add" icon={Plus} label="Teacher Input" /><NavButton id="list" icon={List} label="Manage Words" /><NavButton id="students" icon={UserRound} label="Students" /></>}
                </div>
              </aside>

              <main className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
                <header className="md:hidden bg-indigo-600 text-white p-4 text-center font-black flex justify-between items-center">
                    <span className="text-lg uppercase tracking-tighter">Vocab Master</span>
                    <div className="flex items-center gap-2"><PlayerIdentityButton mobile /><TeacherAccessButton mobile /></div>
                </header>

                <div className={`shrink-0 border-b px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${cloudStatus === 'error' || cloudStatus === 'unconfigured' ? 'border-amber-100 bg-amber-50 text-amber-700' : cloudStatus === 'saving' || cloudStatus === 'loading' ? 'border-indigo-100 bg-indigo-50 text-indigo-700' : 'border-emerald-100 bg-emerald-50 text-emerald-700'}`}>
                  <span className="flex min-w-0 items-center gap-2">{cloudStatus === 'error' || cloudStatus === 'unconfigured' ? <CloudOff size={16} className="shrink-0" /> : <Cloud size={16} className="shrink-0" />}<span className="break-words">{cloudStatus === 'unconfigured' ? 'Cloud setup required. Local study data remains available.' : cloudMessage || 'Shared library ready.'}</span></span>
                  <span className="flex gap-2">
                    {cloudStatus === 'error' && <button onClick={() => pendingCloudWriteRef.current && isTeacher ? setSyncNonce(value => value + 1) : reloadCloudLibrary()} className="rounded-lg bg-white px-3 py-1 text-indigo-600 shadow-sm">{pendingCloudWriteRef.current && isTeacher ? 'Retry Save' : 'Retry Load'}</button>}
                    {isTeacher && <button onClick={prepareLocalMigration} className="rounded-lg bg-white px-3 py-1 text-indigo-600 shadow-sm">Publish Local Library to Cloud</button>}
                  </span>
                </div>
                {identityStatus === 'unavailable' && <div role="status" className="shrink-0 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800">{identityMessage || 'Player identity setup is pending. Study and games remain available.'}</div>}

                <div className="flex-1 overflow-auto relative">
                    {cloudStatus === 'loading' && !cloudReady ? (
                      <div className="flex h-full flex-col items-center justify-center p-8 text-center"><RotateCw size={46} className="mb-4 animate-spin text-indigo-400" /><h2 className="text-2xl font-black text-gray-800">Loading shared library</h2><p className="mt-2 font-medium text-gray-400">Connecting to the teacher's vocabulary collection…</p></div>
                    ) : <>
                      {activeTab === 'study' && <StudyMode words={words} folders={folders} initialFolderId={sharedFolderParam} />}
                      {activeTab === 'quiz' && <QuizMode words={words} folders={folders} setIsDirty={setIsCurrentTabDirty} username={username} playerId={playerProfile?.user_id} />}
                      {activeTab === 'spelling' && <SpellingMode words={words} folders={folders} setIsDirty={setIsCurrentTabDirty} username={username} playerId={playerProfile?.user_id} />}
                      {activeTab === 'adventure' && <GameHubMode words={words} folders={folders} setIsDirty={setIsCurrentTabDirty} username={username} playerId={playerProfile?.user_id} hubRequestVersion={gameHubRequestVersion} />}
                      {isTeacher && activeTab === 'add' && <AddMode words={words} setWords={setWords} folders={folders} setFolders={setFolders} setActiveTab={setActiveTab} />}
                      {isTeacher && activeTab === 'list' && <ListMode words={words} setWords={setWords} folders={folders} setFolders={setFolders} />}
                      {isTeacher && activeTab === 'students' && <StudentManagement />}
                    </>}
                </div>
                <nav className="md:hidden bg-white border-t flex justify-between shadow-lg z-20 shrink-0 pb-safe overflow-x-auto custom-scrollbar">
                    <NavButton id="study" icon={BookOpen} label="Cards" />
                    <NavButton id="quiz" icon={Brain} label="Quiz" />
                    <NavButton id="spelling" icon={Keyboard} label="Spell" />
                    <NavButton id="adventure" icon={Zap} label="Game" />
                    {isTeacher && <><NavButton id="add" icon={Plus} label="Add" /><NavButton id="list" icon={List} label="Manage" /><NavButton id="students" icon={UserRound} label="Students" /></>}
                </nav>

                {teacherLogin}

                {migrationDialog && (
                  <div className="absolute inset-0 z-[145] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl md:p-8">
                      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-indigo-100 text-indigo-600"><Upload size={30} /></div>
                      <h2 className="text-2xl font-black text-gray-800">Publish Local Library?</h2>
                      <p className="mt-2 font-medium text-gray-500">This will replace the current cloud library with the data saved in this browser: <strong>{migrationDialog.library.folders.length} folders</strong> and <strong>{migrationDialog.library.words.length} words</strong>. Existing IDs and folder hierarchy will be preserved.</p>
                      {migrationDialog.error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-600">{migrationDialog.error}</p>}
                      <div className="mt-6 grid grid-cols-2 gap-3"><button disabled={migrationDialog.publishing} onClick={() => setMigrationDialog(null)} className="rounded-xl border-2 border-gray-200 py-3 font-black text-gray-600">Cancel</button><button disabled={migrationDialog.publishing} onClick={publishLocalLibrary} className="rounded-xl bg-indigo-600 py-3 font-black text-white shadow-md disabled:opacity-50">{migrationDialog.publishing ? 'Publishing…' : 'Publish to Cloud'}</button></div>
                    </div>
                  </div>
                )}

                {migrationMessage && <div className="absolute bottom-24 left-1/2 z-[130] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 rounded-2xl bg-gray-900 p-4 text-center text-sm font-bold text-white shadow-xl md:bottom-6">{migrationMessage}<button onClick={() => setMigrationMessage('')} className="ml-3 underline">Dismiss</button></div>}

                {showPlayerProfile && playerProfile && (
                  <div className="absolute inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-7 text-center shadow-2xl">
                      <UserRound size={42} className="mx-auto mb-4 text-indigo-600" />
                      <h2 className="text-2xl font-black text-gray-800">Player Profile</h2>
                      <p className="mt-5 break-words rounded-2xl bg-indigo-50 p-4 text-xl font-black text-indigo-700">{playerProfile.display_name}</p>
                      <p className="mb-5 mt-2 text-sm font-bold text-indigo-600">{playerProfile.form_status === 'approved'
                        ? `Form ${playerProfile.approved_form_level}`
                        : playerProfile.form_status === 'pending'
                          ? `Form ${playerProfile.requested_form_level} · Pending Teacher Approval`
                          : 'Form not yet assigned'}</p>
                      {playerProfile.form_status === 'approved' && playerProfile.form_effective_week_start > new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) &&
                        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-800">Your Form change takes effect for weekly rankings on {playerProfile.form_effective_week_start}. This week's group stays on your previous Form.</p>}
                      {xpSummary ? <div className="mb-5 grid grid-cols-2 gap-2 text-left"><div className="rounded-2xl bg-amber-50 p-4"><p className="text-xs font-bold text-amber-700">This Week</p><p className="text-xl font-black text-amber-900">⭐ {xpSummary.weekly_xp} XP</p></div><div className="rounded-2xl bg-indigo-50 p-4"><p className="text-xs font-bold text-indigo-600">Unique Words</p><p className="text-xl font-black text-indigo-900">{xpSummary.unique_vocab_credited}</p></div></div> : <p className="mb-5 text-xs font-bold text-gray-500">{xpSummaryError ? 'Learning XP is temporarily unavailable.' : 'Loading learning XP…'}</p>}
                      <p className="mb-5 text-sm text-gray-500">Your player name and approved Form are teacher managed. Use this browser to keep your anonymous player account.</p>
                      <button onClick={() => setShowPlayerProfile(false)} className="w-full rounded-2xl bg-indigo-600 py-4 font-black text-white">Close</button>
                    </div>
                  </div>
                )}

                {pendingTab && (
                  <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in p-4">
                      <div className="bg-white p-6 md:p-8 rounded-3xl shadow-2xl transform text-center max-w-sm w-full border-2 border-gray-100">
                          <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm">
                              <AlertTriangle size={32} className="text-yellow-600" />
                          </div>
                          <h3 className="text-2xl font-black text-gray-800 mb-2">Switch Section?</h3>
                          <p className="text-gray-500 mb-8 text-sm md:text-base font-medium">Are you sure you want to leave? Your active session progress will be lost.</p>
                          <div className="flex gap-4 w-full">
                              <button onClick={() => setPendingTab(null)} className="flex-1 bg-gray-100 text-gray-600 font-bold py-4 rounded-xl hover:bg-gray-200 transition-all border-2 border-transparent">Cancel</button>
                              <button onClick={() => { setActiveTab(pendingTab); setPendingTab(null); setIsCurrentTabDirty(false); }} className="flex-1 bg-red-500 text-white font-bold py-4 rounded-xl shadow-lg hover:bg-red-600 transition-all">Leave</button>
                          </div>
                      </div>
                  </div>
                )}
              </main>
            </div>
          );
        }
export default App;

