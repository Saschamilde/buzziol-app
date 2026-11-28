"use client";

import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  User,
  Clock,
  CalendarDays,
  Calendar as CalendarIcon,
  ListTodo,
  Car,
  UserPlus,
  Trash2,
  KeyRound,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Pencil,
  X,
  Eye,
  Phone,
  Mail,
  MapPinned,
  Building2,
  AlertTriangle,
  CheckCircle,
  Lock,
  LogOut,
  Fuel,
  ArrowUpDown,
  Search,
  Link2,
  Check,
  RefreshCw,
} from "lucide-react";

// 1. Supabase Verbindung
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const supabase = createClient(supabaseUrl, supabaseKey);

const LICENSE_CLASSES = ["Klasse B", "Klasse B197", "Klasse 78"] as const;
const VEHICLE_COLORS = ["Weiß", "Cremé", "Anthrazit"] as const;
const FUEL_TYPES = ["Diesel", "Benzin"] as const;
const TRANSMISSIONS = ["Schalter", "Automatik"] as const;

type StudentSortField = "student_number" | "last_name" | "first_name" | "expiry_date";
type SortDirection = "asc" | "desc";
type StudentStatusFilter = "all" | "active" | "completed";
type UserRole = "teacher" | "student" | null;

// Hilfsfunktion: Erlaubte Getriebe je nach Führerscheinklasse
const getAllowedCarsForClass = (licenseClass?: string): ("Automatik" | "Schalter")[] => {
  const cls = licenseClass || "Klasse B";
  if (cls === "Klasse B") return ["Schalter"];
  if (cls === "Klasse 78") return ["Automatik"];
  return ["Automatik", "Schalter"];
};

// Hilfsfunktion: Addiert Minuten auf eine Uhrzeit (HH, MM)
const addMinutesToTime = (hourStr: string, minuteStr: string, addMins: number) => {
  const total = (parseInt(hourStr, 10) * 60 + parseInt(minuteStr, 10) + addMins) % (24 * 60);
  const newH = String(Math.floor(total / 60)).padStart(2, "0");
  const newM = String(total % 60).padStart(2, "0");
  return { hour: newH, minute: newM };
};

// Hilfsfunktion: Formatiert die Schülernummer (z. B. 1 -> #001)
const formatStudentNumber = (num?: number | null) => {
  if (num === undefined || num === null) return "";
  return `#${String(num).padStart(3, "0")}`;
};

// Hilfsfunktion: Erzeugt den Schüler-Login-Namen:
// 1. 3 erste Buchstaben Nachname + 2. 3 erste Buchstaben Vorname + 3. Geburtsdatum (TTMMJJJJ)
const buildStudentLoginName = (firstName: string, lastName: string, birthDateIso: string) => {
  const cleanPart = (val: string) =>
    val
      .toUpperCase()
      .replace(/Ä/g, "AE")
      .replace(/Ö/g, "OE")
      .replace(/Ü/g, "UE")
      .replace(/ß/g, "SS")
      .replace(/[^A-Z]/g, "");

  const ln3 = cleanPart(lastName).slice(0, 3).padEnd(3, "X");
  const fn3 = cleanPart(firstName).slice(0, 3).padEnd(3, "X");

  let dobCompact = "00000000";
  if (birthDateIso) {
    const parts = birthDateIso.split("-");
    if (parts.length === 3) {
      dobCompact = `${parts[2]}${parts[1]}${parts[0]}`;
    } else {
      dobCompact = birthDateIso.replace(/[^0-9]/g, "");
    }
  }

  return `${ln3}${fn3}${dobCompact}`;
};

// Wandelt Login-Eingabe (Login-Name ohne '@' oder normale E-Mail) in Auth-E-Mail um
const toAuthIdentifier = (rawInput: string) => {
  const trimmed = rawInput.trim();
  if (trimmed.includes("@")) return trimmed.toLowerCase();
  const normalizedLogin = trimmed.toUpperCase().replace(/\s+/g, "");
  return `${normalizedLogin.toLowerCase()}@login.buzziol.local`;
};

export default function Home() {
  // Authentifizierung & Rolle
  const [session, setSession] = useState<any>(null);
  const [userRole, setUserRole] = useState<UserRole>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [studentLinkError, setStudentLinkError] = useState("");

  // Einladungslink-Zustände (2-stufige Schüler-Registrierung ohne Mail-Bestätigung)
  const [inviteToken, setInviteToken] = useState<string>("");
  const [inviteStep, setInviteStep] = useState<1 | 2>(1);
  const [regFirstName, setRegFirstName] = useState<string>("");
  const [regLastName, setRegLastName] = useState<string>("");
  const [regBirthDate, setRegBirthDate] = useState<string>("");
  const [computedLoginName, setComputedLoginName] = useState<string>("");
  const [inviteInvalid, setInviteInvalid] = useState<boolean>(false);
  const [inviteChecking, setInviteChecking] = useState<boolean>(false);
  const [regPassword, setRegPassword] = useState("");
  const [regPasswordConfirm, setRegPasswordConfirm] = useState("");
  const [regError, setRegError] = useState("");
  const [regSubmitting, setRegSubmitting] = useState(false);

  // Feedback für kopierten Einladungslink (Student-ID)
  const [copiedInviteId, setCopiedInviteId] = useState<string>("");

  // Daten für Lehrer-Ansicht
  const [students, setStudents] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);

  // Neue Maske: Schüler anlegen & Einmallink erstellen
  const [inviteFirstNameInput, setInviteFirstNameInput] = useState("");
  const [inviteLastNameInput, setInviteLastNameInput] = useState("");
  const [inviteBirthDateInput, setInviteBirthDateInput] = useState("");
  const [inviteLicenseClassInput, setInviteLicenseClassInput] = useState<string>("Klasse B");
  const [inviteCreateStatus, setInviteCreateStatus] = useState("");
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState("");
  const [generatedInviteLabel, setGeneratedInviteLabel] = useState("");
  const [generatedLinkCopied, setGeneratedLinkCopied] = useState(false);

  // Daten für Schüler-Ansicht (nur eigenes Profil + anonymisierte Kalender-Slots)
  const [ownStudentProfile, setOwnStudentProfile] = useState<any>(null);
  const [studentCalendarSlots, setStudentCalendarSlots] = useState<any[]>([]);

  // Selbst-Bearbeitung der persönlichen Daten & Meilensteine im Schüler-Bereich
  const [isEditingOwnProfile, setIsEditingOwnProfile] = useState(false);
  const [ownStreetName, setOwnStreetName] = useState("");
  const [ownHouseNumber, setOwnHouseNumber] = useState("");
  const [ownPostalCode, setOwnPostalCode] = useState("");
  const [ownCity, setOwnCity] = useState("");
  const [ownSchoolWork, setOwnSchoolWork] = useState("");
  const [ownPhone, setOwnPhone] = useState("");
  const [ownEmail, setOwnEmail] = useState("");
  const [ownHasGlasses, setOwnHasGlasses] = useState(false);
  const [ownCitizenOfficeDate, setOwnCitizenOfficeDate] = useState("");
  const [ownTheoryCompletionDate, setOwnTheoryCompletionDate] = useState("");
  const [ownTheoryPassedDate, setOwnTheoryPassedDate] = useState("");
  const [ownProfileSaving, setOwnProfileSaving] = useState(false);
  const [ownProfileStatus, setOwnProfileStatus] = useState("");

  // Suche, Filter & Sortierung der Schülerliste
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  const [studentStatusFilter, setStudentStatusFilter] = useState<StudentStatusFilter>("all");
  const [studentSortBy, setStudentSortBy] = useState<StudentSortField>("student_number");
  const [studentSortDir, setStudentSortDir] = useState<SortDirection>("asc");

  // Zustände für neues Fahrzeug anlegen
  const [newManufacturer, setNewManufacturer] = useState("");
  const [newModelType, setNewModelType] = useState("");
  const [newVehicleColor, setNewVehicleColor] = useState<string>("Weiß");
  const [newFuelType, setNewFuelType] = useState<string>("Diesel");
  const [newTransmission, setNewTransmission] = useState<string>("Schalter");
  const [newLicensePlate, setNewLicensePlate] = useState("");
  const [vehicleStatus, setVehicleStatus] = useState("");

  // Zustände für neuen Schüler anlegen (aufgeteilt in Vor-/Nachname und Straße/Hausnummer)
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");
  const [newLicenseClass, setNewLicenseClass] = useState<string>("Klasse B");
  const [newStreetName, setNewStreetName] = useState("");
  const [newHouseNumber, setNewHouseNumber] = useState("");
  const [newPostalCode, setNewPostalCode] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newSchoolWork, setNewSchoolWork] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newBirthDate, setNewBirthDate] = useState("");
  const [newHasGlasses, setNewHasGlasses] = useState(false);
  const [newIsCompleted, setNewIsCompleted] = useState(false);
  const [newCitizenOfficeDate, setNewCitizenOfficeDate] = useState("");
  const [newTheoryCompletion, setNewTheoryCompletion] = useState("");
  const [newTheoryPassedDate, setNewTheoryPassedDate] = useState("");
  const [newPracticalPassedDate, setNewPracticalPassedDate] = useState("");
  const [newLicenseExpiry, setNewLicenseExpiry] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [studentStatus, setStudentStatus] = useState("");

  // Zustände für Termin-Formular
  const [selectedStudent, setSelectedStudent] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [date, setDate] = useState("");
  const [startHour, setStartHour] = useState("08");
  const [startMinute, setStartMinute] = useState("00");
  const [endHour, setEndHour] = useState("09");
  const [endMinute, setEndMinute] = useState("00");
  const [driveType, setDriveType] = useState("Übungsfahrt");
  const [car, setCar] = useState<"Automatik" | "Schalter">("Schalter");
  const [pickupLocation, setPickupLocation] = useState("Fahrschule");
  const [status, setStatus] = useState("");

  // Zustände für das Termin-Bearbeiten-Modal
  const [editingApt, setEditingApt] = useState<any>(null);
  const [editStudentId, setEditStudentId] = useState("");
  const [editVehicleId, setEditVehicleId] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editStartHour, setEditStartHour] = useState("08");
  const [editStartMinute, setEditStartMinute] = useState("00");
  const [editEndHour, setEditEndHour] = useState("09");
  const [editEndMinute, setEditEndMinute] = useState("00");
  const [editDriveType, setEditDriveType] = useState("Übungsfahrt");
  const [editCar, setEditCar] = useState<"Automatik" | "Schalter">("Schalter");
  const [editPickupLocation, setEditPickupLocation] = useState("Fahrschule");

  // Zustand für das Schüler-Profil-Modal
  const [viewingStudent, setViewingStudent] = useState<any>(null);
  const [editStudentProfile, setEditStudentProfile] = useState<any>(null);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editStreetName, setEditStreetName] = useState("");
  const [editHouseNumber, setEditHouseNumber] = useState("");

  // Zustand für die angezeigte Woche
  const [weekOffset, setWeekOffset] = useState(0);
  const [mounted, setMounted] = useState(false);

  // Nächste freie Schülernummer berechnen (höchste vergebene Nummer + 1, mindestens 1)
  const getNextStudentNumber = () => {
    const maxExisting = students.reduce((max, s) => {
      const n = Number(s.student_number);
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    return maxExisting + 1;
  };

  // Rolle & zugehörige Daten laden (inkl. automatischem Einlösen eines offenen Invite-Tokens)
  const loadSessionContext = async (activeSession: any) => {
    setStudentLinkError("");

    if (!activeSession?.user?.id) {
      setUserRole(null);
      setStudents([]);
      setAppointments([]);
      setVehicles([]);
      setOwnStudentProfile(null);
      setStudentCalendarSlots([]);
      setAuthLoading(false);
      return;
    }

    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", activeSession.user.id)
      .maybeSingle();

    const detectedRole: UserRole = roleRow?.role === "teacher" ? "teacher" : "student";
    setUserRole(detectedRole);

    if (detectedRole === "teacher") {
      await fetchTeacherData();
    } else {
      const meta = activeSession.user.user_metadata || {};
      const urlToken =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("invite")
          : null;
      const tokenToClaim = urlToken || inviteToken || meta.invite_token || null;

      if (tokenToClaim) {
        const { data: claimedOk, error: rpcErr } = await supabase.rpc("claim_student_invite", {
          p_token: String(tokenToClaim),
          p_full_name:
            regFirstName && regLastName
              ? `${regFirstName.trim()} ${regLastName.trim()}`
              : meta.full_name || null,
          p_birth_date: regBirthDate || meta.birth_date || null,
          p_login_id: computedLoginName || meta.login_name || null,
        });

        if (rpcErr) {
          setStudentLinkError(`RPC-Fehler: ${rpcErr.message}`);
        } else if (claimedOk) {
          if (typeof window !== "undefined" && window.location.search.includes("invite=")) {
            window.history.replaceState({}, "", window.location.pathname);
          }
          setInviteToken("");
        } else {
          setStudentLinkError(
            `Kein passendes Schülerprofil zum Token gefunden (Token: ${String(tokenToClaim).slice(
              0,
              8
            )}...).`
          );
        }
      }

      await fetchStudentData(activeSession.user.id);
    }

    setAuthLoading(false);
  };

  useEffect(() => {
    setMounted(true);

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tokenParam = params.get("invite");
      if (tokenParam) {
        setInviteToken(tokenParam);
        setInviteStep(1);
        setInviteChecking(true);
        supabase
          .rpc("get_invite_info", { p_token: tokenParam })
          .then(({ data, error }) => {
            setInviteChecking(false);
            const row = Array.isArray(data) ? data[0] : data;
            if (error || !row || row.already_used) {
              setInviteInvalid(true);
            } else {
              const full = String(row.student_name || "").trim();
              const parts = full.split(/\s+/);
              if (parts.length > 1) {
                const last = parts.pop() || "";
                setRegFirstName(parts.join(" "));
                setRegLastName(last);
              } else {
                setRegFirstName(full);
                setRegLastName("");
              }
              setRegBirthDate(row.birth_date || "");
              setInviteInvalid(false);
            }
          });
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      loadSessionContext(session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      loadSessionContext(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Schüler anlegen & Einmallink erstellen
  const handleCreateStudentInviteLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteCreateStatus("");

    if (!inviteFirstNameInput.trim() || !inviteLastNameInput.trim()) {
      setInviteCreateStatus("Bitte Vorname und Nachname eingeben!");
      return;
    }

    setInviteCreateStatus("Schüler & Einmallink werden erstellt...");
    const nextNumber = getNextStudentNumber();
    const combinedName = `${inviteFirstNameInput.trim()} ${inviteLastNameInput.trim()}`;
    const chosenClass = inviteLicenseClassInput || "Klasse B";

    const { data: insertedRows, error } = await supabase
      .from("students")
      .insert([
        {
          student_number: nextNumber,
          name: combinedName,
          birth_date: inviteBirthDateInput || null,
          license_class: chosenClass,
        },
      ])
      .select()
      .single();

    if (error || !insertedRows) {
      setInviteCreateStatus("Fehler: " + (error?.message || "Unbekannter Fehler"));
      return;
    }

    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const fullLink = `${origin}/?invite=${insertedRows.invite_token}`;

    setGeneratedInviteUrl(fullLink);
    setGeneratedInviteLabel(
      `${formatStudentNumber(insertedRows.student_number)} · ${insertedRows.name} (${insertedRows.license_class})`
    );
    setGeneratedLinkCopied(false);
    setInviteFirstNameInput("");
    setInviteLastNameInput("");
    setInviteBirthDateInput("");
    setInviteLicenseClassInput("Klasse B");
    setInviteCreateStatus("Schüler angelegt & Einmallink erstellt! ✅");
    await fetchTeacherData();
    setTimeout(() => setInviteCreateStatus(""), 3500);
  };

  // Den frisch erzeugten Einmallink kopieren
  const handleCopyGeneratedInviteUrl = async () => {
    if (!generatedInviteUrl) return;
    try {
      await navigator.clipboard.writeText(generatedInviteUrl);
      setGeneratedLinkCopied(true);
      setTimeout(() => setGeneratedLinkCopied(false), 3000);
    } catch {
      window.prompt("Einmallink kopieren:", generatedInviteUrl);
    }
  };

  // Schritt 1 der Schüler-Registrierung bestätigen -> Login-Namen erzeugen & Schritt 2 öffnen
  const handleConfirmNameAndBirthDate = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError("");

    if (!regFirstName.trim() || !regLastName.trim()) {
      setRegError("Bitte Vorname und Nachname ausfüllen.");
      return;
    }
    if (!regBirthDate) {
      setRegError("Bitte dein Geburtsdatum angeben.");
      return;
    }

    const generated = buildStudentLoginName(regFirstName.trim(), regLastName.trim(), regBirthDate);
    setComputedLoginName(generated);
    setInviteStep(2);
  };

  // Schritt 2 der Schüler-Registrierung: Account mit Login-Namen + Passwort anlegen & sofort einloggen
  const handleCompleteStudentRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError("");

    if (!inviteToken || inviteInvalid) {
      setRegError("Dieser Einladungslink ist ungültig oder wurde bereits verwendet.");
      return;
    }
    if (!computedLoginName) {
      setInviteStep(1);
      return;
    }
    if (regPassword.length < 6) {
      setRegError("Das Passwort muss mindestens 6 Zeichen lang sein.");
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setRegError("Die beiden Passwörter stimmen nicht überein.");
      return;
    }

    setRegSubmitting(true);
    const correctedFullName = `${regFirstName.trim()} ${regLastName.trim()}`;
    const internalAuthEmail = toAuthIdentifier(computedLoginName);

    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: internalAuthEmail,
      password: regPassword,
      options: {
        data: {
          invite_token: String(inviteToken),
          login_name: computedLoginName,
          full_name: correctedFullName,
          birth_date: regBirthDate,
        },
      },
    });

    if (signUpError) {
      setRegSubmitting(false);
      setRegError("Account konnte nicht erstellt werden: " + signUpError.message);
      return;
    }

    let activeSession = signUpData.session;
    if (!activeSession) {
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: internalAuthEmail,
        password: regPassword,
      });
      if (signInError || !signInData.session) {
        setRegSubmitting(false);
        setRegError(
          "Anmeldung fehlgeschlagen. Bitte prüfe in Supabase unter Authentication -> Providers -> Email, dass 'Confirm email' deaktiviert ist."
        );
        return;
      }
      activeSession = signInData.session;
    }

    const { data: claimed, error: claimError } = await supabase.rpc("claim_student_invite", {
      p_token: String(inviteToken),
      p_full_name: correctedFullName,
      p_birth_date: regBirthDate,
      p_login_id: computedLoginName,
    });

    setRegSubmitting(false);

    if (claimError || !claimed) {
      await supabase.auth.signOut();
      setRegError("Der Einladungslink konnte nicht eingelöst werden (eventuell bereits verwendet).");
      return;
    }

    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", window.location.pathname);
    }
    setInviteToken("");
    setInviteStep(1);
    setSession(activeSession);
    await loadSessionContext(activeSession);
  };

  // Bearbeitungsmodus für eigene Schüler-Daten öffnen
  const startEditingOwnProfile = () => {
    if (!ownStudentProfile) return;
    const { street, number } = splitStreetAndNumber(ownStudentProfile.street || "");
    setOwnStreetName(street);
    setOwnHouseNumber(number);
    setOwnPostalCode(ownStudentProfile.postal_code || "");
    setOwnCity(ownStudentProfile.city || "");
    setOwnSchoolWork(ownStudentProfile.school_or_workplace || "");
    setOwnPhone(ownStudentProfile.phone || "");
    setOwnEmail(
      ownStudentProfile.email && !ownStudentProfile.email.endsWith("@login.buzziol.local")
        ? ownStudentProfile.email
        : ""
    );
    setOwnHasGlasses(Boolean(ownStudentProfile.has_glasses));
    setOwnCitizenOfficeDate(ownStudentProfile.citizen_office_date || "");
    setOwnTheoryCompletionDate(ownStudentProfile.theory_completion_date || "");
    setOwnTheoryPassedDate(ownStudentProfile.theory_passed_date || "");
    setOwnProfileStatus("");
    setIsEditingOwnProfile(true);
  };

  // Eigene Schüler-Kontaktdaten & Meilenstein-Daten speichern
  const handleSaveOwnProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownStudentProfile || !session?.user?.id) return;

    setOwnProfileSaving(true);
    setOwnProfileStatus("");

    const combinedStreet = [ownStreetName.trim(), ownHouseNumber.trim()].filter(Boolean).join(" ");
    const theoryExpiryCalculated = calculateTheoryExpiry(ownTheoryCompletionDate);
    const practicalExpiryCalculated = calculatePracticalExpiry(ownTheoryPassedDate);

    const { error } = await supabase
      .from("students")
      .update({
        street: combinedStreet || null,
        postal_code: ownPostalCode.trim() || null,
        city: ownCity.trim() || null,
        school_or_workplace: ownSchoolWork.trim() || null,
        phone: ownPhone.trim() || null,
        email: ownEmail.trim() || null,
        has_glasses: ownHasGlasses,
        citizen_office_date: ownCitizenOfficeDate || null,
        theory_completion_date: ownTheoryCompletionDate || null,
        theory_exam_expiry: theoryExpiryCalculated || null,
        theory_passed_date: ownTheoryPassedDate || null,
        practical_exam_expiry: practicalExpiryCalculated || null,
      })
      .eq("id", ownStudentProfile.id);

    setOwnProfileSaving(false);

    if (error) {
      setOwnProfileStatus("Fehler beim Speichern: " + error.message);
    } else {
      await fetchStudentData(session.user.id);
      setIsEditingOwnProfile(false);
      setOwnProfileStatus("Deine Daten wurden gespeichert! ✅");
      setTimeout(() => setOwnProfileStatus(""), 3500);
    }
  };

  // Einladungslink in die Zwischenablage kopieren
  const handleCopyInviteLink = async (student: any) => {
    if (!student?.invite_token || typeof window === "undefined") return;
    const url = `${window.location.origin}/?invite=${student.invite_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInviteId(student.id);
      setTimeout(() => setCopiedInviteId(""), 3000);
    } catch {
      window.prompt("Einladungslink kopieren:", url);
    }
  };

  // Neuen Einmal-Einladungslink für einen Schüler erzeugen
  const handleRegenerateInvite = async (student: any) => {
    if (
      !window.confirm(
        `Neuen Einmal-Link für "${student.name}" erstellen? (Der bisherige Zugang wird dabei getrennt)`
      )
    ) {
      return;
    }
    const newToken = crypto.randomUUID();
    const { error } = await supabase
      .from("students")
      .update({
        invite_token: newToken,
        invite_used: false,
        user_id: null,
      })
      .eq("id", student.id);

    if (error) {
      alert("Fehler beim Erstellen eines neuen Links: " + error.message);
    } else {
      await fetchTeacherData();
      if (viewingStudent && viewingStudent.id === student.id) {
        setViewingStudent({
          ...viewingStudent,
          invite_token: newToken,
          invite_used: false,
          user_id: null,
        });
      }
    }
  };

  // Passende Fahrzeuge aus der Flotte für eine Führerscheinklasse filtern
  const getMatchingVehiclesForClass = (licenseClass?: string) => {
    const allowedTransmissions = getAllowedCarsForClass(licenseClass);
    return vehicles.filter((v) => allowedTransmissions.includes(v.transmission));
  };

  // Fahrtart ändern
  const handleDriveTypeChange = (newType: string) => {
    setDriveType(newType);
    if (newType === "Abschlussfahrt B197") {
      const end = addMinutesToTime(startHour, startMinute, 15);
      setEndHour(end.hour);
      setEndMinute(end.minute);
      const schalterVehicle = vehicles.find((v) => v.transmission === "Schalter");
      if (schalterVehicle) {
        setSelectedVehicleId(schalterVehicle.id);
      }
      setCar("Schalter");
    } else if (newType === "Prüfung") {
      const end = addMinutesToTime(startHour, startMinute, 60);
      setEndHour(end.hour);
      setEndMinute(end.minute);
    } else {
      const roundedM = String(Math.floor(parseInt(startMinute, 10) / 15) * 15).padStart(2, "0");
      setStartMinute(roundedM);
    }
  };

  const handleEditDriveTypeChange = (newType: string) => {
    setEditDriveType(newType);
    if (newType === "Abschlussfahrt B197") {
      const end = addMinutesToTime(editStartHour, editStartMinute, 15);
      setEditEndHour(end.hour);
      setEditEndMinute(end.minute);
      const schalterVehicle = vehicles.find((v) => v.transmission === "Schalter");
      if (schalterVehicle) {
        setEditVehicleId(schalterVehicle.id);
      }
      setEditCar("Schalter");
    } else if (newType === "Prüfung") {
      const end = addMinutesToTime(editStartHour, editStartMinute, 60);
      setEditEndHour(end.hour);
      setEditEndMinute(end.minute);
    } else {
      const roundedM = String(Math.floor(parseInt(editStartMinute, 10) / 15) * 15).padStart(2, "0");
      setEditStartMinute(roundedM);
    }
  };

  // Startzeit-Änderung
  const handleStartHourChange = (h: string) => {
    setStartHour(h);
    if (driveType === "Abschlussfahrt B197") {
      const end = addMinutesToTime(h, startMinute, 15);
      setEndHour(end.hour);
      setEndMinute(end.minute);
    } else if (driveType === "Prüfung") {
      const end = addMinutesToTime(h, startMinute, 60);
      setEndHour(end.hour);
      setEndMinute(end.minute);
    }
  };

  const handleStartMinuteChange = (m: string) => {
    setStartMinute(m);
    if (driveType === "Abschlussfahrt B197") {
      const end = addMinutesToTime(startHour, m, 15);
      setEndHour(end.hour);
      setEndMinute(end.minute);
    } else if (driveType === "Prüfung") {
      const end = addMinutesToTime(startHour, m, 60);
      setEndHour(end.hour);
      setEndMinute(end.minute);
    }
  };

  const handleEditStartHourChange = (h: string) => {
    setEditStartHour(h);
    if (editDriveType === "Abschlussfahrt B197") {
      const end = addMinutesToTime(h, editStartMinute, 15);
      setEditEndHour(end.hour);
      setEditEndMinute(end.minute);
    } else if (editDriveType === "Prüfung") {
      const end = addMinutesToTime(h, editStartMinute, 60);
      setEditEndHour(end.hour);
      setEditEndMinute(end.minute);
    }
  };

  const handleEditStartMinuteChange = (m: string) => {
    setEditStartMinute(m);
    if (editDriveType === "Abschlussfahrt B197") {
      const end = addMinutesToTime(editStartHour, m, 15);
      setEditEndHour(end.hour);
      setEditEndMinute(end.minute);
    } else if (editDriveType === "Prüfung") {
      const end = addMinutesToTime(editStartHour, m, 60);
      setEditEndHour(end.hour);
      setEditEndMinute(end.minute);
    }
  };

  // Fahrzeugauswahl beim Erstellen automatisch an die Führerscheinklasse anpassen
  const handleSelectStudentForAppointment = (studentId: string) => {
    setSelectedStudent(studentId);
    if (!studentId) return;
    const student = students.find((s) => String(s.id) === String(studentId));
    if (!student) return;

    const allowed = getAllowedCarsForClass(student.license_class);
    const matching = getMatchingVehiclesForClass(student.license_class);

    if (matching.length > 0) {
      const preferSchalter =
        driveType === "Abschlussfahrt B197" ? matching.find((v) => v.transmission === "Schalter") : null;
      const stillValid = matching.find((v) => String(v.id) === String(selectedVehicleId));
      const chosen = preferSchalter || stillValid || matching[0];
      setSelectedVehicleId(chosen.id);
      setCar(chosen.transmission === "Schalter" ? "Schalter" : "Automatik");
    } else {
      setSelectedVehicleId("");
      if (!allowed.includes(car)) {
        setCar(allowed[0]);
      }
    }
  };

  const handleSelectVehicleForAppointment = (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    const v = vehicles.find((item) => String(item.id) === String(vehicleId));
    if (v) {
      setCar(v.transmission === "Schalter" ? "Schalter" : "Automatik");
    }
  };

  // Fahrzeugauswahl beim Bearbeiten automatisch an die Führerscheinklasse anpassen
  const handleSelectEditStudentForAppointment = (studentId: string) => {
    setEditStudentId(studentId);
    const student = students.find((s) => String(s.id) === String(studentId));
    if (!student) return;

    const allowed = getAllowedCarsForClass(student.license_class);
    const matching = getMatchingVehiclesForClass(student.license_class);

    if (matching.length > 0) {
      const preferSchalter =
        editDriveType === "Abschlussfahrt B197"
          ? matching.find((v) => v.transmission === "Schalter")
          : null;
      const stillValid = matching.find((v) => String(v.id) === String(editVehicleId));
      const chosen = preferSchalter || stillValid || matching[0];
      setEditVehicleId(chosen.id);
      setEditCar(chosen.transmission === "Schalter" ? "Schalter" : "Automatik");
    } else {
      setEditVehicleId("");
      if (!allowed.includes(editCar)) {
        setEditCar(allowed[0]);
      }
    }
  };

  const handleSelectEditVehicleForAppointment = (vehicleId: string) => {
    setEditVehicleId(vehicleId);
    const v = vehicles.find((item) => String(item.id) === String(vehicleId));
    if (v) {
      setEditCar(v.transmission === "Schalter" ? "Schalter" : "Automatik");
    }
  };

  // Login ausführen (unterstützt Login-Namen wie DRAMAX15052006 sowie normale E-Mail)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    const authIdentifier = toAuthIdentifier(loginEmail);
    const { error } = await supabase.auth.signInWithPassword({
      email: authIdentifier,
      password: loginPassword,
    });
    if (error) {
      setLoginError("Anmeldung fehlgeschlagen: Login-Name/E-Mail oder Passwort falsch.");
    }
  };

  // Logout ausführen
  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  // Farb-Badge für Führerscheinklasse
  const getLicenseClassBadge = (licenseClass?: string) => {
    const cls = licenseClass || "Klasse B";
    if (cls === "Klasse B197") {
      return {
        label: cls,
        style: "bg-purple-100 text-purple-900 border border-purple-300",
      };
    }
    if (cls === "Klasse 78") {
      return {
        label: cls,
        style: "bg-teal-100 text-teal-900 border border-teal-300",
      };
    }
    return {
      label: cls,
      style: "bg-sky-100 text-sky-900 border border-sky-300",
    };
  };

  // Farbpunkt für Fahrzeugfarbe
  const getVehicleColorSwatch = (color?: string) => {
    if (color === "Anthrazit") return "bg-[#3f3f46] border-zinc-600";
    if (color === "Cremé") return "bg-[#efe6d0] border-amber-300";
    return "bg-white border-zinc-400";
  };

  // 15-Minuten-Slots von 07:00 bis 00:00 Uhr
  const timeSlots: { time: string; isFullHour: boolean }[] = [];
  for (let hour = 7; hour <= 23; hour++) {
    const hStr = String(hour).padStart(2, "0");
    timeSlots.push({ time: `${hStr}:00`, isFullHour: true });
    timeSlots.push({ time: `${hStr}:15`, isFullHour: false });
    timeSlots.push({ time: `${hStr}:30`, isFullHour: false });
    timeSlots.push({ time: `${hStr}:45`, isFullHour: false });
  }
  timeSlots.push({ time: "00:00", isFullHour: true });

  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
  const minutes15 = ["00", "15", "30", "45"];
  const minutes5 = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

  // Hilfsfunktion: Wandelt YYYY-MM-DD in DD.MM.YYYY um
  const formatDateGerman = (dateString: string) => {
    if (!dateString) return "Nicht angegeben";
    const parts = dateString.split("-");
    if (parts.length !== 3) return dateString;
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  };

  // Hilfsfunktion: Berechnet exakt 2 Jahre nach dem Theorie-Abschluss
  const calculateTheoryExpiry = (completionDateStr: string) => {
    if (!completionDateStr) return "";
    const dateObj = new Date(completionDateStr);
    if (isNaN(dateObj.getTime())) return "";
    dateObj.setFullYear(dateObj.getFullYear() + 2);
    return formatDateString(dateObj);
  };

  // Hilfsfunktion: Berechnet exakt 1 Jahr nach der bestandenen Theorieprüfung
  const calculatePracticalExpiry = (passedDateStr: string) => {
    if (!passedDateStr) return "";
    const dateObj = new Date(passedDateStr);
    if (isNaN(dateObj.getTime())) return "";
    dateObj.setFullYear(dateObj.getFullYear() + 1);
    return formatDateString(dateObj);
  };

  const formatDateString = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  // Hilfsfunktion: Zerlegt "Vorname Nachname" sauber für das Bearbeiten-Modal
  const splitFullName = (fullName: string) => {
    if (!fullName) return { first: "", last: "" };
    const parts = fullName.trim().split(/\s+/);
    if (parts.length === 1) return { first: parts[0], last: "" };
    const last = parts.pop() || "";
    return { first: parts.join(" "), last };
  };

  // Hilfsfunktion: Zerlegt "Straße Hausnummer" sauber für das Bearbeiten-Modal
  const splitStreetAndNumber = (streetStr: string) => {
    if (!streetStr) return { street: "", number: "" };
    const match = streetStr.trim().match(/^(.*?)\s+(\d+.*)$/);
    if (match) {
      return { street: match[1], number: match[2] };
    }
    return { street: streetStr.trim(), number: "" };
  };

  // Hilfsfunktion: Relevantes Ablaufdatum eines Schülers ermitteln
  const getRelevantExpiryDate = (student: any): string => {
    if (student?.theory_passed_date) {
      return calculatePracticalExpiry(student.theory_passed_date);
    }
    return student?.license_application_expiry || "";
  };

  // Gefilterte und sortierte Schülerliste erzeugen
  const getFilteredAndSortedStudents = () => {
    const dirMultiplier = studentSortDir === "asc" ? 1 : -1;
    const rawQuery = studentSearchQuery.trim().toLowerCase();
    const numericQuery = rawQuery.replace(/^#/, "").replace(/^0+/, "");

    const filtered = students.filter((s) => {
      if (studentStatusFilter === "active" && Boolean(s.is_completed)) return false;
      if (studentStatusFilter === "completed" && !Boolean(s.is_completed)) return false;

      if (!rawQuery) return true;

      const formattedNum = formatStudentNumber(s.student_number).toLowerCase();
      const plainNum =
        s.student_number !== null && s.student_number !== undefined ? String(s.student_number) : "";
      const nameMatch = String(s.name || "").toLowerCase().includes(rawQuery);
      const classMatch = String(s.license_class || "").toLowerCase().includes(rawQuery);
      const cityMatch = String(s.city || "").toLowerCase().includes(rawQuery);
      const numMatch =
        formattedNum.includes(rawQuery) || (numericQuery !== "" && plainNum === numericQuery);

      return nameMatch || classMatch || cityMatch || numMatch;
    });

    return filtered.sort((a, b) => {
      if (studentSortBy === "student_number") {
        const numA = a.student_number ?? Number.MAX_SAFE_INTEGER;
        const numB = b.student_number ?? Number.MAX_SAFE_INTEGER;
        if (numA !== numB) return (numA - numB) * dirMultiplier;
        return String(a.name || "").localeCompare(String(b.name || ""), "de");
      }

      if (studentSortBy === "first_name") {
        const nameA = splitFullName(a.name || "");
        const nameB = splitFullName(b.name || "");
        const cmpFirst = nameA.first.localeCompare(nameB.first, "de", { sensitivity: "base" });
        if (cmpFirst !== 0) return cmpFirst * dirMultiplier;
        return nameA.last.localeCompare(nameB.last, "de", { sensitivity: "base" }) * dirMultiplier;
      }

      if (studentSortBy === "last_name") {
        const nameA = splitFullName(a.name || "");
        const nameB = splitFullName(b.name || "");
        const cmpLast = nameA.last.localeCompare(nameB.last, "de", { sensitivity: "base" });
        if (cmpLast !== 0) return cmpLast * dirMultiplier;
        return nameA.first.localeCompare(nameB.first, "de", { sensitivity: "base" }) * dirMultiplier;
      }

      const expA = getRelevantExpiryDate(a);
      const expB = getRelevantExpiryDate(b);
      if (!expA && !expB) {
        return (a.student_number ?? 999999) - (b.student_number ?? 999999);
      }
      if (!expA) return 1;
      if (!expB) return -1;
      const cmpDate = expA.localeCompare(expB);
      if (cmpDate !== 0) return cmpDate * dirMultiplier;
      return String(a.name || "").localeCompare(String(b.name || ""), "de");
    });
  };

  // Daten für Lehrer laden
  const fetchTeacherData = async () => {
    const { data: studentData } = await supabase
      .from("students")
      .select("*")
      .order("student_number", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true });
    if (studentData) setStudents(studentData);

    const { data: aptData } = await supabase
      .from("availabilities")
      .select("*, students(*)")
      .order("date", { ascending: true })
      .order("start_time", { ascending: true });

    if (aptData) setAppointments(aptData);

    const { data: vehicleData } = await supabase
      .from("vehicles")
      .select("*")
      .order("manufacturer", { ascending: true });

    if (vehicleData) {
      setVehicles(vehicleData);
      if (vehicleData.length > 0 && !selectedVehicleId) {
        setSelectedVehicleId(vehicleData[0].id);
        setCar(vehicleData[0].transmission === "Schalter" ? "Schalter" : "Automatik");
      }
    }
  };

  // Daten für Schüler laden (strikt nur eigenes Profil + anonymisierte Kalender-Slots)
  const fetchStudentData = async (userId: string) => {
    const { data: myStudent } = await supabase
      .from("students")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    setOwnStudentProfile(myStudent || null);

    const { data: slotsData } = await supabase.rpc("get_student_calendar_slots");
    if (slotsData) {
      setStudentCalendarSlots(slotsData);
    } else {
      setStudentCalendarSlots([]);
    }
  };

  // Fahrzeug anlegen
  const handleAddVehicle = async () => {
    if (!newManufacturer.trim() || !newModelType.trim() || !newLicensePlate.trim()) {
      setVehicleStatus("Bitte Hersteller, Typ und Kennzeichen eingeben!");
      return;
    }

    setVehicleStatus("Wird gespeichert...");
    const { error } = await supabase.from("vehicles").insert([
      {
        manufacturer: newManufacturer.trim(),
        model_type: newModelType.trim(),
        color: newVehicleColor,
        fuel_type: newFuelType,
        transmission: newTransmission,
        license_plate: newLicensePlate.trim().toUpperCase(),
      },
    ]);

    if (error) {
      setVehicleStatus("Fehler: " + error.message);
    } else {
      setVehicleStatus("Fahrzeug hinzugefügt! ✅");
      setNewManufacturer("");
      setNewModelType("");
      setNewVehicleColor("Weiß");
      setNewFuelType("Diesel");
      setNewTransmission("Schalter");
      setNewLicensePlate("");
      fetchTeacherData();
      setTimeout(() => setVehicleStatus(""), 3000);
    }
  };

  // Fahrzeug löschen
  const handleDeleteVehicle = async (vehicleId: string, label: string) => {
    if (!window.confirm(`Fahrzeug "${label}" wirklich löschen?`)) return;

    const { error } = await supabase.from("vehicles").delete().eq("id", vehicleId);
    if (error) {
      alert("Fehler beim Löschen des Fahrzeugs: " + error.message);
    } else {
      if (String(selectedVehicleId) === String(vehicleId)) {
        setSelectedVehicleId("");
      }
      fetchTeacherData();
    }
  };

  // Schüler anlegen mit Profil-Daten
  const handleAddStudent = async () => {
    if (!newFirstName.trim() || !newLastName.trim()) {
      setStudentStatus("Bitte Vorname und Nachname eingeben!");
      return;
    }
    setStudentStatus("Wird gespeichert...");

    const nextNumber = getNextStudentNumber();
    const combinedName = `${newFirstName.trim()} ${newLastName.trim()}`;
    const combinedStreet = [newStreetName.trim(), newHouseNumber.trim()].filter(Boolean).join(" ");
    const theoryExpiryCalculated = calculateTheoryExpiry(newTheoryCompletion);
    const practicalExpiryCalculated = calculatePracticalExpiry(newTheoryPassedDate);

    const { data: insertedStudents, error } = await supabase
      .from("students")
      .insert([
        {
          student_number: nextNumber,
          name: combinedName,
          license_class: newLicenseClass || "Klasse B",
          street: combinedStreet || null,
          postal_code: newPostalCode.trim() || null,
          city: newCity.trim() || null,
          school_or_workplace: newSchoolWork.trim() || null,
          phone: newPhone.trim() || null,
          email: newEmail.trim() || null,
          birth_date: newBirthDate || null,
          has_glasses: newHasGlasses,
          is_completed: newIsCompleted,
          citizen_office_date: newCitizenOfficeDate || null,
          theory_completion_date: newTheoryCompletion || null,
          theory_exam_expiry: theoryExpiryCalculated || null,
          theory_passed_date: newTheoryPassedDate || null,
          practical_passed_date: newPracticalPassedDate || null,
          practical_exam_expiry: practicalExpiryCalculated || null,
          license_application_expiry: newLicenseExpiry || null,
          notes: newNotes.trim() || null,
        },
      ])
      .select();

    if (error) {
      setStudentStatus("Fehler: " + error.message);
    } else {
      const assignedNum = insertedStudents?.[0]?.student_number;
      setStudentStatus(
        assignedNum
          ? `Schüler ${formatStudentNumber(assignedNum)} hinzugefügt! ✅`
          : "Schüler hinzugefügt! ✅"
      );
      setNewFirstName("");
      setNewLastName("");
      setNewLicenseClass("Klasse B");
      setNewStreetName("");
      setNewHouseNumber("");
      setNewPostalCode("");
      setNewCity("");
      setNewSchoolWork("");
      setNewPhone("");
      setNewEmail("");
      setNewBirthDate("");
      setNewHasGlasses(false);
      setNewIsCompleted(false);
      setNewCitizenOfficeDate("");
      setNewTheoryCompletion("");
      setNewTheoryPassedDate("");
      setNewPracticalPassedDate("");
      setNewLicenseExpiry("");
      setNewNotes("");
      fetchTeacherData();
      setTimeout(() => setStudentStatus(""), 3000);
    }
  };

  // Schüler Profil aktualisieren
  const handleUpdateStudentProfile = async () => {
    if (!editStudentProfile) return;
    if (!editFirstName.trim() || !editLastName.trim()) {
      alert("Bitte Vorname und Nachname ausfüllen!");
      return;
    }

    const combinedName = `${editFirstName.trim()} ${editLastName.trim()}`;
    const combinedStreet = [editStreetName.trim(), editHouseNumber.trim()].filter(Boolean).join(" ");
    const theoryExpiryCalculated = calculateTheoryExpiry(editStudentProfile.theory_completion_date);
    const practicalExpiryCalculated = calculatePracticalExpiry(editStudentProfile.theory_passed_date);

    const { error } = await supabase
      .from("students")
      .update({
        name: combinedName,
        license_class: editStudentProfile.license_class || "Klasse B",
        street: combinedStreet || null,
        postal_code: editStudentProfile.postal_code,
        city: editStudentProfile.city,
        school_or_workplace: editStudentProfile.school_or_workplace,
        phone: editStudentProfile.phone,
        email: editStudentProfile.email,
        birth_date: editStudentProfile.birth_date,
        has_glasses: editStudentProfile.has_glasses,
        is_completed: editStudentProfile.is_completed || false,
        citizen_office_date: editStudentProfile.citizen_office_date || null,
        theory_completion_date: editStudentProfile.theory_completion_date || null,
        theory_exam_expiry: theoryExpiryCalculated || null,
        theory_passed_date: editStudentProfile.theory_passed_date || null,
        practical_passed_date: editStudentProfile.practical_passed_date || null,
        practical_exam_expiry: practicalExpiryCalculated || null,
        license_application_expiry: editStudentProfile.license_application_expiry || null,
        notes: editStudentProfile.notes,
      })
      .eq("id", editStudentProfile.id);

    if (error) {
      alert("Fehler beim Speichern des Profils: " + error.message);
    } else {
      setEditStudentProfile(null);
      fetchTeacherData();
    }
  };

  // Schüler löschen
  const handleDeleteStudent = async (studentId: string, studentName: string) => {
    if (
      !window.confirm(
        `Schüler "${studentName}" wirklich löschen? (Dabei werden auch alle zugehörigen Termine entfernt)`
      )
    )
      return;

    await supabase.from("availabilities").delete().eq("student_id", studentId);
    const { error } = await supabase.from("students").delete().eq("id", studentId);

    if (error) {
      alert("Fehler beim Löschen des Schülers: " + error.message);
    } else {
      fetchTeacherData();
    }
  };

  // Termin speichern
  const handleSave = async () => {
    if (!selectedStudent || !date) {
      setStatus("Bitte Schüler und Datum ausfüllen!");
      return;
    }

    const student = students.find((s) => String(s.id) === String(selectedStudent));
    const allowedCars = getAllowedCarsForClass(student?.license_class);
    const matchingVehicles = getMatchingVehiclesForClass(student?.license_class);

    let chosenVehicle = matchingVehicles.find((v) => String(v.id) === String(selectedVehicleId));
    if (!chosenVehicle && matchingVehicles.length > 0) {
      chosenVehicle = matchingVehicles[0];
    }

    const finalCar: "Automatik" | "Schalter" = chosenVehicle
      ? chosenVehicle.transmission === "Schalter"
        ? "Schalter"
        : "Automatik"
      : allowedCars.includes(car)
      ? car
      : allowedCars[0];

    const startTime = `${startHour}:${startMinute}`;
    const endTime = `${endHour}:${endMinute}`;

    setStatus("Wird gespeichert...");
    const { error } = await supabase.from("availabilities").insert([
      {
        student_id: selectedStudent,
        date: date,
        start_time: startTime,
        end_time: endTime,
        drive_type: driveType,
        car: finalCar,
        vehicle_id: chosenVehicle ? chosenVehicle.id : null,
        license_plate: chosenVehicle ? chosenVehicle.license_plate : null,
        pickup_location: pickupLocation,
      },
    ]);

    if (error) {
      setStatus("Fehler beim Speichern: " + error.message);
    } else {
      setStatus("Termin erfolgreich gespeichert! ✅");
      setDate("");
      setPickupLocation("Fahrschule");
      setDriveType("Übungsfahrt");
      fetchTeacherData();
      setTimeout(() => setStatus(""), 3000);
    }
  };

  // Termin löschen
  const handleDelete = async (id: string) => {
    if (!window.confirm("Diesen Termin wirklich löschen?")) return;

    const { error } = await supabase.from("availabilities").delete().eq("id", id);

    if (error) {
      alert("Fehler beim Löschen: " + error.message);
    } else {
      fetchTeacherData();
    }
  };

  // Termin Bearbeiten Modal öffnen
  const openEditModal = (apt: any) => {
    setEditingApt(apt);
    setEditStudentId(apt.student_id);
    setEditDate(apt.date);
    const [sH, sM] = apt.start_time ? apt.start_time.split(":") : ["08", "00"];
    const [eH, eM] = apt.end_time ? apt.end_time.split(":") : ["09", "00"];
    setEditStartHour(sH);
    setEditStartMinute(sM);
    setEditEndHour(eH);
    setEditEndMinute(eM);
    setEditDriveType(apt.drive_type || "Übungsfahrt");

    const student =
      students.find((s) => String(s.id) === String(apt.student_id)) || apt.students;
    const allowed = getAllowedCarsForClass(student?.license_class);
    const matching = getMatchingVehiclesForClass(student?.license_class);

    const existingVehicle =
      matching.find((v) => String(v.id) === String(apt.vehicle_id)) ||
      matching.find((v) => v.license_plate === apt.license_plate) ||
      matching.find((v) => v.transmission === apt.car) ||
      matching[0];

    if (existingVehicle) {
      setEditVehicleId(existingVehicle.id);
      setEditCar(existingVehicle.transmission === "Schalter" ? "Schalter" : "Automatik");
    } else {
      setEditVehicleId("");
      const initialCar: "Automatik" | "Schalter" =
        apt.car === "Schalter" ? "Schalter" : "Automatik";
      setEditCar(allowed.includes(initialCar) ? initialCar : allowed[0]);
    }

    setEditPickupLocation(apt.pickup_location || "Fahrschule");
  };

  // Termin aktualisieren
  const handleUpdate = async () => {
    if (!editingApt) return;

    const student = students.find((s) => String(s.id) === String(editStudentId));
    const allowedCars = getAllowedCarsForClass(student?.license_class);
    const matchingVehicles = getMatchingVehiclesForClass(student?.license_class);

    let chosenVehicle = matchingVehicles.find((v) => String(v.id) === String(editVehicleId));
    if (!chosenVehicle && matchingVehicles.length > 0) {
      chosenVehicle = matchingVehicles[0];
    }

    const finalCar: "Automatik" | "Schalter" = chosenVehicle
      ? chosenVehicle.transmission === "Schalter"
        ? "Schalter"
        : "Automatik"
      : allowedCars.includes(editCar)
      ? editCar
      : allowedCars[0];

    const startTime = `${editStartHour}:${editStartMinute}`;
    const endTime = `${editEndHour}:${editEndMinute}`;

    const { error } = await supabase
      .from("availabilities")
      .update({
        student_id: editStudentId,
        date: editDate,
        start_time: startTime,
        end_time: endTime,
        drive_type: editDriveType,
        car: finalCar,
        vehicle_id: chosenVehicle ? chosenVehicle.id : null,
        license_plate: chosenVehicle ? chosenVehicle.license_plate : null,
        pickup_location: editPickupLocation,
      })
      .eq("id", editingApt.id);

    if (error) {
      alert("Fehler beim Aktualisieren: " + error.message);
    } else {
      setEditingApt(null);
      fetchTeacherData();
    }
  };

  // Kalenderwoche berechnen
  const getCalendarWeek = (d: Date) => {
    const target = new Date(d.valueOf());
    const dayNr = (d.getDay() + 6) % 7;
    target.setDate(target.getDate() - dayNr + 3);
    const firstThursday = target.valueOf();
    target.setMonth(0, 1);
    if (target.getDay() !== 4) {
      target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
    }
    return Math.ceil((1 + Math.abs((firstThursday - target.valueOf()) / 86400000)) / 7);
  };

  const getDaysForCurrentWeek = () => {
    const now = new Date();
    const currentDayOfWeek = now.getDay() === 0 ? 6 : now.getDay() - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - currentDayOfWeek + weekOffset * 7);

    const days = [];
    for (let i = 0; i < 7; i++) {
      const day = new Date(monday);
      day.setDate(monday.getDate() + i);
      days.push(day);
    }
    return days;
  };

  const weekDays = mounted ? getDaysForCurrentWeek() : [];
  const currentKW = weekDays.length > 0 ? getCalendarWeek(weekDays[0]) : 1;

  const formatTime = (timeString: string) => {
    if (!timeString) return "";
    return timeString.substring(0, 5);
  };

  const timeToMinutes = (timeStr: string) => {
    if (!timeStr) return 0;
    const parts = timeStr.split(":");
    return parseInt(parts[0]) * 60 + parseInt(parts[1]);
  };

  // Statistik-Minuten für einen Termin
  const getAppointmentStatMinutes = (apt: any) => {
    if (apt.drive_type === "Prüfung") return 55;
    return Math.max(0, timeToMinutes(apt.end_time) - timeToMinutes(apt.start_time));
  };

  // Fahrstunden-Statistik für einen Schüler berechnen
  const computeStatsFromList = (aptList: any[]) => {
    const stats = {
      uebungMin: 0,
      ueberlandMin: 0,
      autobahnMin: 0,
      nachtMin: 0,
      pruefungCount: 0,
      pruefungMin: 0,
      totalMin: 0,
      schalterTrainingMin: 0,
      b197AbschlussfahrtMin: 0,
      b197AbschlussfahrtDone: false,
      firstLessonDate: "",
      firstExamDate: "",
    };

    aptList.forEach((apt) => {
      const dur = getAppointmentStatMinutes(apt);
      const isSchalter = apt.car === "Schalter";

      if (apt.drive_type === "Prüfung") {
        stats.pruefungCount += 1;
        stats.pruefungMin += 55;
        if (apt.date && (!stats.firstExamDate || apt.date < stats.firstExamDate)) {
          stats.firstExamDate = apt.date;
        }
      } else if (apt.drive_type === "Abschlussfahrt B197") {
        stats.totalMin += dur;
        stats.b197AbschlussfahrtMin += dur;
        if (dur >= 15) {
          stats.b197AbschlussfahrtDone = true;
        }
        if (apt.date && (!stats.firstLessonDate || apt.date < stats.firstLessonDate)) {
          stats.firstLessonDate = apt.date;
        }
      } else {
        stats.totalMin += dur;
        if (isSchalter) {
          stats.schalterTrainingMin += dur;
        }
        if (apt.date && (!stats.firstLessonDate || apt.date < stats.firstLessonDate)) {
          stats.firstLessonDate = apt.date;
        }
        if (apt.drive_type === "Überlandfahrt") stats.ueberlandMin += dur;
        else if (apt.drive_type === "Autobahnfahrt") stats.autobahnMin += dur;
        else if (apt.drive_type === "Nachtfahrt") stats.nachtMin += dur;
        else stats.uebungMin += dur;
      }
    });

    return stats;
  };

  const getStudentDrivingStats = (studentId: string) => {
    const studentApts = appointments.filter((apt) => apt.student_id === studentId);
    return computeStatsFromList(studentApts);
  };

  // Hilfsfunktion: Differenz zwischen zwei YYYY-MM-DD Daten in Monaten
  const diffInMonths = (startDateStr: string, endDateStr: string): number | null => {
    if (!startDateStr || !endDateStr) return null;
    const start = new Date(`${startDateStr}T00:00:00`);
    const end = new Date(`${endDateStr}T00:00:00`);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;
    const diffDays = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays < 0) return null;
    return diffDays / 30.4375;
  };

  // Einzelne Zeitrahmen eines Schülers berechnen (in Monaten)
  const getStudentTimeframes = (student: any) => {
    const stats = getStudentDrivingStats(student.id);

    const theoryToExamMonths = diffInMonths(
      student.theory_completion_date,
      student.theory_passed_date
    );

    const firstPracticalEnd = stats.firstExamDate || student.practical_passed_date;
    const firstDriveToPracticalMonths = diffInMonths(stats.firstLessonDate, firstPracticalEnd);

    let registrationStart = student.citizen_office_date;
    if (!registrationStart && student.license_application_expiry) {
      const expObj = new Date(`${student.license_application_expiry}T00:00:00`);
      if (!isNaN(expObj.getTime())) {
        expObj.setFullYear(expObj.getFullYear() - 1);
        registrationStart = formatDateString(expObj);
      }
    }
    const registrationToPracticalMonths = diffInMonths(
      registrationStart,
      student.practical_passed_date
    );

    return {
      firstLessonDate: stats.firstLessonDate,
      firstExamDate: firstPracticalEnd,
      theoryToExamMonths,
      firstDriveToPracticalMonths,
      registrationToPracticalMonths,
    };
  };

  // Durchschnitt der Übungsminuten NUR über abgeschlossene Ausbildungen
  const getCompletedPracticeAverage = () => {
    const completedStudents = students.filter((s) => Boolean(s.is_completed));
    if (completedStudents.length === 0) {
      return { count: 0, avgUebungMin: 0 };
    }
    const totalUebungMin = completedStudents.reduce(
      (sum, student) => sum + getStudentDrivingStats(student.id).uebungMin,
      0
    );
    return {
      count: completedStudents.length,
      avgUebungMin: totalUebungMin / completedStudents.length,
    };
  };

  // Durchschnittliche Zeitfenster (in Monaten)
  const getTimeframeAverages = () => {
    const t1Values: number[] = [];
    const t2Values: number[] = [];
    const t3Values: number[] = [];

    students.forEach((student) => {
      const tf = getStudentTimeframes(student);

      if (tf.theoryToExamMonths !== null) {
        t1Values.push(tf.theoryToExamMonths);
      }

      if (Boolean(student.is_completed)) {
        if (tf.firstDriveToPracticalMonths !== null) t2Values.push(tf.firstDriveToPracticalMonths);
        if (tf.registrationToPracticalMonths !== null) t3Values.push(tf.registrationToPracticalMonths);
      }
    });

    const avg = (arr: number[]) =>
      arr.length > 0 ? arr.reduce((sum, v) => sum + v, 0) / arr.length : null;

    return {
      t1Avg: avg(t1Values),
      t1Count: t1Values.length,
      t2Avg: avg(t2Values),
      t2Count: t2Values.length,
      t3Avg: avg(t3Values),
      t3Count: t3Values.length,
    };
  };

  const formatMonths = (months: number | null) => {
    if (months === null) return "—";
    return `${months.toFixed(1).replace(".", ",")} Mon.`;
  };

  const formatLessonUnits = (mins: number) => {
    const units = (mins / 45).toFixed(1).replace(".0", "").replace(".", ",");
    return `${units} Std. (${Math.round(mins)} Min.)`;
  };

  const formatDiffUnits = (diffMins: number) => {
    const roundedMins = Math.round(diffMins);
    if (Math.abs(roundedMins) < 5) {
      return "Genau im Schnitt";
    }
    const sign = roundedMins > 0 ? "+" : "-";
    const units = (Math.abs(diffMins) / 45).toFixed(1).replace(".0", "").replace(".", ",");
    return `${sign}${units} Std. (${sign}${Math.abs(roundedMins)} Min.)`;
  };

  // Kartendesign im Kalender: NUR "Prüfung" (praktische Prüfung) pulsiert
  const getCardDesign = (carName: string, driveType: string, isCompact = false) => {
    let borderStyle = isCompact
      ? "border-[3px] border-[#3f3f46] shadow-md"
      : "border-[10px] border-[#3f3f46] shadow-2xl";
    if (carName === "Schalter") {
      borderStyle = isCompact
        ? "border-[3px] border-white shadow-md"
        : "border-[10px] border-white shadow-2xl";
    }

    let bgStyle = "bg-orange-500 text-white";
    let timeTextBg = "bg-black/30 text-white font-bold";

    if (driveType === "Autobahnfahrt") {
      bgStyle = "bg-blue-600 text-white";
    } else if (driveType === "Überlandfahrt") {
      bgStyle = "bg-green-600 text-white";
    } else if (driveType === "Nachtfahrt") {
      bgStyle = "bg-yellow-400 text-black";
      timeTextBg = "bg-black/20 text-black font-bold";
    } else if (driveType === "Abschlussfahrt B197") {
      bgStyle = "bg-purple-600 text-white";
    } else if (driveType === "Prüfung") {
      bgStyle = "bg-red-600 text-white animate-pulse";
    }

    return { borderStyle, bgStyle, timeTextBg };
  };

  // Ladebildschirm während Session-Check
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#f7f5f0] flex items-center justify-center text-zinc-600 font-semibold">
        Wird geladen...
      </div>
    );
  }

  // =========================================================================
  // ANSICHT 1: EINLADUNGSLINK REGISTRIERUNG (2 Schritte, ohne E-Mail-Bestätigung)
  // =========================================================================
  if (!session && inviteToken) {
    return (
      <div className="min-h-screen bg-[#f7f5f0] text-zinc-900 p-4 font-sans flex flex-col items-center justify-center">
        <div className="max-w-sm w-full bg-white p-8 rounded-xl shadow-xl border border-zinc-200">
          <div className="flex flex-col items-center border-b-4 border-red-600 pb-4 mb-6">
            <img src="/logo.png" alt="Buzziol Fahrschule Logo" className="h-14 object-contain mb-2" />
            <p className="text-zinc-500 text-xs font-bold uppercase tracking-wider">
              {inviteStep === 1 ? "Schritt 1/2 · Name & Geburtsdatum" : "Schritt 2/2 · Login & Passwort"}
            </p>
          </div>

          {inviteChecking ? (
            <p className="text-sm text-zinc-600 text-center font-semibold py-4">
              Einladungslink wird geprüft...
            </p>
          ) : inviteInvalid ? (
            <div className="space-y-4 text-center">
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-lg">
                Dieser Einladungslink ist ungültig oder wurde bereits verwendet. Bitte frag deinen Fahrlehrer nach einem neuen Link.
              </div>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.history.replaceState({}, "", window.location.pathname);
                  }
                  setInviteToken("");
                }}
                className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-bold py-2.5 rounded-lg text-xs"
              >
                ZUR ANMELDUNG
              </button>
            </div>
          ) : inviteStep === 1 ? (
            <form onSubmit={handleConfirmNameAndBirthDate} className="space-y-4">
              <div className="bg-yellow-500/15 border border-yellow-500/40 rounded-lg p-3 text-xs text-zinc-800">
                Bitte prüfe deinen Namen (ggf. korrigieren) und trage dein Geburtsdatum ein.
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 mb-1 uppercase">
                    Vorname *
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-sm font-bold focus:outline-none focus:border-yellow-600"
                    value={regFirstName}
                    onChange={(e) => setRegFirstName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 mb-1 uppercase">
                    Nachname *
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-sm font-bold focus:outline-none focus:border-yellow-600"
                    value={regLastName}
                    onChange={(e) => setRegLastName(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-500 mb-1 uppercase">
                  Geburtsdatum *
                </label>
                <input
                  type="date"
                  required
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600"
                  value={regBirthDate}
                  onChange={(e) => setRegBirthDate(e.target.value)}
                />
              </div>

              {regError && (
                <p className="text-xs font-semibold text-red-600 text-center">{regError}</p>
              )}

              <button
                type="submit"
                className="w-full bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-bold py-3 rounded-lg transition-all active:scale-95 shadow-md text-sm"
              >
                ANGABEN BESTÄTIGEN & WEITER
              </button>
            </form>
          ) : (
            <form onSubmit={handleCompleteStudentRegistration} className="space-y-4">
              <div className="bg-[#f7f5f0] border border-zinc-300 rounded-lg p-3 space-y-1">
                <span className="block text-[10px] font-bold text-zinc-500 uppercase">
                  Dein Login-Name (3x Nachname + 3x Vorname + Geburtsdatum)
                </span>
                <p className="font-mono font-black text-base text-zinc-900 tracking-wide">
                  {computedLoginName}
                </p>
                <p className="text-[11px] text-zinc-500">
                  Merke dir diesen Login-Namen für künftige Anmeldungen.
                </p>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-500 mb-1 uppercase">
                  Passwort vergeben (min. 6 Zeichen) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-500 mb-1 uppercase">
                  Passwort bestätigen *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600"
                  value={regPasswordConfirm}
                  onChange={(e) => setRegPasswordConfirm(e.target.value)}
                />
              </div>

              {regError && (
                <p className="text-xs font-semibold text-red-600 text-center">{regError}</p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setInviteStep(1)}
                  className="bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-bold py-3 px-3 rounded-lg text-xs"
                >
                  Zurück
                </button>
                <button
                  type="submit"
                  disabled={regSubmitting}
                  className="flex-1 bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-bold py-3 rounded-lg transition-all active:scale-95 shadow-md text-sm disabled:opacity-60"
                >
                  {regSubmitting ? "WIRD EINGERICHTET..." : "ZUGANG ERSTELLEN & ZUM PROFIL"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // ANSICHT 2: LOGIN-BILDSCHIRM (Lehrer & Schüler)
  // =========================================================================
  if (!session) {
    return (
      <div className="min-h-screen bg-[#f7f5f0] text-zinc-900 p-4 font-sans flex flex-col items-center justify-center">
        <div className="max-w-sm w-full bg-white p-8 rounded-xl shadow-xl border border-zinc-200">
          <div className="flex flex-col items-center border-b-4 border-red-600 pb-4 mb-6">
            <img src="/logo.png" alt="Buzziol Fahrschule Logo" className="h-14 object-contain mb-2" />
            <p className="text-zinc-500 text-xs font-bold uppercase tracking-wider flex items-center gap-1">
              <Lock size={13} className="text-red-600" /> Geschützter Bereich
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-zinc-500 mb-1 uppercase">
                Login-Name oder E-Mail
              </label>
              <input
                type="text"
                required
                placeholder="z. B. DRAMAX15052006 oder E-Mail"
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-500 mb-1 uppercase">Passwort</label>
              <input
                type="password"
                required
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
              />
            </div>

            {loginError && (
              <p className="text-xs font-semibold text-red-600 text-center">{loginError}</p>
            )}

            <button
              type="submit"
              className="w-full bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-bold py-3 rounded-lg transition-all active:scale-95 shadow-md text-sm"
            >
              ANMELDEN
            </button>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ANSICHT 3: GESCHÜTZTE SCHÜLER-ANSICHT (nur eigene Daten + "Belegt"-Blöcke)
  // =========================================================================
  if (userRole === "student") {
    const ownSlots = studentCalendarSlots.filter((slot) => Boolean(slot.is_own));
    const myStats = computeStatsFromList(ownSlots);
    const myClassBadge = getLicenseClassBadge(ownStudentProfile?.license_class);
    const myIsB197 = (ownStudentProfile?.license_class || "Klasse B") === "Klasse B197";
    const mySchalterUnits = (myStats.schalterTrainingMin / 45)
      .toFixed(1)
      .replace(".0", "")
      .replace(".", ",");
    const mySchalterTargetMet = myStats.schalterTrainingMin >= 450;

    return (
      <div className="min-h-screen bg-[#f7f5f0] text-zinc-900 p-4 font-sans pb-20">
        {/* Header */}
        <div className="max-w-6xl mx-auto mt-6 border-b-4 border-red-600 pb-4 mb-8 flex flex-col items-center relative">
          <button
            onClick={handleLogout}
            className="sm:absolute sm:right-0 sm:top-0 mb-3 sm:mb-0 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
            title="Abmelden"
          >
            <LogOut size={14} /> Abmelden
          </button>

          <img src="/logo.png" alt="Buzziol Fahrschule Logo" className="h-14 object-contain mb-2" />
          <p className="text-zinc-600 text-sm">
            Hallo {ownStudentProfile ? splitFullName(ownStudentProfile.name).first : ""}! 👋 Dein
            persönlicher Ausbildungsbereich.
          </p>
        </div>

        {!ownStudentProfile ? (
          <div className="max-w-md mx-auto bg-white p-6 rounded-xl shadow-xl border border-zinc-200 text-center space-y-3">
            <p className="text-sm font-bold text-zinc-800">
              Dein Account ist noch keinem Schülerprofil zugeordnet.
            </p>
            <p className="text-xs text-zinc-600">
              Bitte nutze den persönlichen Einladungslink deines Fahrlehrers.
            </p>
            {studentLinkError && (
              <p className="text-xs font-mono text-red-600 bg-red-50 p-2 rounded border border-red-200">
                {studentLinkError}
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Persönliche Übersicht & Ausbildungsstand */}
            <div className="max-w-2xl mx-auto bg-white p-6 rounded-xl shadow-xl border border-zinc-200 mb-8 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-zinc-200 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 bg-yellow-500/20 text-yellow-800 rounded-full flex items-center justify-center font-black text-lg">
                    {ownStudentProfile.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {ownStudentProfile.student_number && (
                        <span className="bg-zinc-800 text-white font-mono text-xs px-2 py-0.5 rounded font-bold">
                          {formatStudentNumber(ownStudentProfile.student_number)}
                        </span>
                      )}
                      <h2 className="text-lg font-bold text-zinc-900">{ownStudentProfile.name}</h2>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${myClassBadge.style}`}>
                        {myClassBadge.label}
                      </span>
                      {ownStudentProfile.has_glasses && (
                        <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full font-bold">
                          👓 Sehhilfe
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <span className="text-xs font-black text-zinc-900 bg-yellow-500/30 px-2.5 py-1 rounded">
                  Gesamt: {formatLessonUnits(myStats.totalMin)}
                </span>
              </div>

              {/* Persönliche Kontaktdaten & Ausbildungs-Meilensteine (vom Schüler selbst bearbeitbar) */}
              <div className="bg-[#f7f5f0] p-4 rounded-xl border border-zinc-200 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-black text-zinc-700 uppercase tracking-wide">
                    Deine persönlichen Daten & Meilensteine
                  </span>
                  {!isEditingOwnProfile && (
                    <button
                      type="button"
                      onClick={startEditingOwnProfile}
                      className="bg-yellow-500 hover:bg-yellow-400 text-zinc-950 text-xs font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 shadow-sm transition-colors"
                    >
                      <Pencil size={12} /> Daten & Meilensteine eintragen
                    </button>
                  )}
                </div>

                {ownProfileStatus && (
                  <p
                    className={`text-xs font-semibold ${
                      ownProfileStatus.includes("Fehler") ? "text-red-600" : "text-green-700"
                    }`}
                  >
                    {ownProfileStatus}
                  </p>
                )}

                {!isEditingOwnProfile ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">Telefon</span>
                      <p className="font-semibold text-zinc-800 flex items-center gap-1 mt-0.5">
                        <Phone size={12} /> {ownStudentProfile.phone || "Nicht angegeben"}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">E-Mail</span>
                      <p className="font-semibold text-zinc-800 flex items-center gap-1 mt-0.5">
                        <Mail size={12} />{" "}
                        {ownStudentProfile.email &&
                        !ownStudentProfile.email.endsWith("@login.buzziol.local")
                          ? ownStudentProfile.email
                          : "Nicht angegeben"}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">Adresse</span>
                      <p className="font-semibold text-zinc-800 flex items-center gap-1 mt-0.5">
                        <MapPinned size={12} />
                        {ownStudentProfile.street ||
                        ownStudentProfile.postal_code ||
                        ownStudentProfile.city
                          ? `${ownStudentProfile.street || ""}, ${
                              ownStudentProfile.postal_code || ""
                            } ${ownStudentProfile.city || ""}`
                          : "Nicht angegeben"}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">
                        Arbeitsort / Schule
                      </span>
                      <p className="font-semibold text-zinc-800 flex items-center gap-1 mt-0.5">
                        <Building2 size={12} /> {ownStudentProfile.school_or_workplace || "Nicht angegeben"}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">
                        Geburtsdatum
                      </span>
                      <p className="font-semibold text-zinc-800 mt-0.5">
                        {formatDateGerman(ownStudentProfile.birth_date)}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">Sehhilfe</span>
                      <p className="font-semibold text-zinc-800 mt-0.5">
                        {ownStudentProfile.has_glasses ? "Ja (Brille / Kontaktlinsen)" : "Nein"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSaveOwnProfile} className="space-y-3 text-xs pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                          Telefonnummer
                        </label>
                        <input
                          type="text"
                          placeholder="z. B. 0171 1234567"
                          className="w-full bg-white border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 focus:outline-none focus:border-yellow-600"
                          value={ownPhone}
                          onChange={(e) => setOwnPhone(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                          Kontakt-E-Mail
                        </label>
                        <input
                          type="email"
                          placeholder="name@beispiel.de"
                          className="w-full bg-white border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 focus:outline-none focus:border-yellow-600"
                          value={ownEmail}
                          onChange={(e) => setOwnEmail(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2">
                        <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                          Straße
                        </label>
                        <input
                          type="text"
                          placeholder="Straße"
                          className="w-full bg-white border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 focus:outline-none focus:border-yellow-600"
                          value={ownStreetName}
                          onChange={(e) => setOwnStreetName(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                          Hausnr.
                        </label>
                        <input
                          type="text"
                          placeholder="Nr."
                          className="w-full bg-white border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 focus:outline-none focus:border-yellow-600"
                          value={ownHouseNumber}
                          onChange={(e) => setOwnHouseNumber(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                          PLZ
                        </label>
                        <input
                          type="text"
                          placeholder="PLZ"
                          className="w-full bg-white border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 focus:outline-none focus:border-yellow-600"
                          value={ownPostalCode}
                          onChange={(e) => setOwnPostalCode(e.target.value)}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                          Ort
                        </label>
                        <input
                          type="text"
                          placeholder="Ort"
                          className="w-full bg-white border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 focus:outline-none focus:border-yellow-600"
                          value={ownCity}
                          onChange={(e) => setOwnCity(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                        Arbeitsort / Schule
                      </label>
                      <input
                        type="text"
                        placeholder="Arbeitsort oder Schule"
                        className="w-full bg-white border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 focus:outline-none focus:border-yellow-600"
                        value={ownSchoolWork}
                        onChange={(e) => setOwnSchoolWork(e.target.value)}
                      />
                    </div>

                    <label className="flex items-center gap-2 bg-white border border-zinc-300 rounded-lg px-3 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="w-4 h-4 text-yellow-600 rounded focus:ring-yellow-500"
                        checked={ownHasGlasses}
                        onChange={(e) => setOwnHasGlasses(e.target.checked)}
                      />
                      <span className="text-xs font-bold text-zinc-700 flex items-center gap-1">
                        <Eye size={14} /> Sehhilfe erforderlich (Brille / Kontaktlinsen)
                      </span>
                    </label>

                    <div className="bg-white p-3 rounded-lg border border-zinc-300 space-y-2">
                      <span className="block text-[10px] font-black text-zinc-700 uppercase tracking-wide">
                        Wichtige Daten (bitte eintragen, sobald erledigt)
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-zinc-600 uppercase mb-1">
                            Anmeldung Bürgeramt
                          </label>
                          <input
                            type="date"
                            className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-1.5 px-2 text-zinc-800 text-xs"
                            value={ownCitizenOfficeDate}
                            onChange={(e) => setOwnCitizenOfficeDate(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-zinc-600 uppercase mb-1">
                            Theorie-Abschluss
                          </label>
                          <input
                            type="date"
                            className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-1.5 px-2 text-zinc-800 text-xs"
                            value={ownTheoryCompletionDate}
                            onChange={(e) => setOwnTheoryCompletionDate(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-zinc-600 uppercase mb-1">
                            Theorie bestanden
                          </label>
                          <input
                            type="date"
                            className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-1.5 px-2 text-zinc-800 text-xs"
                            value={ownTheoryPassedDate}
                            onChange={(e) => setOwnTheoryPassedDate(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsEditingOwnProfile(false)}
                        className="flex-1 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-bold py-2 rounded-lg text-xs"
                      >
                        Abbrechen
                      </button>
                      <button
                        type="submit"
                        disabled={ownProfileSaving}
                        className="flex-1 bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-bold py-2 rounded-lg text-xs shadow-sm disabled:opacity-60"
                      >
                        {ownProfileSaving ? "Speichert..." : "Änderungen speichern"}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* B197 Schaltwagen-Nachweis falls Klasse B197 */}
              {myIsB197 && (
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-purple-900 uppercase tracking-wide">
                      B197 Schaltwagen-Nachweis
                    </span>
                    {mySchalterTargetMet && myStats.b197AbschlussfahrtDone && (
                      <span className="bg-green-100 text-green-800 text-[10px] font-bold px-1.5 py-0.5 rounded">
                        Vollständig ✅
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="bg-white p-2 rounded border border-purple-200 flex flex-col">
                      <span className="text-[10px] font-bold text-zinc-500 uppercase">
                        Schalter (min. 10×45m)
                      </span>
                      <span
                        className={`font-black mt-0.5 ${
                          mySchalterTargetMet ? "text-green-700" : "text-purple-900"
                        }`}
                      >
                        {mySchalterUnits} / 10 Std. ({myStats.schalterTrainingMin} Min.)
                        {mySchalterTargetMet ? " ✅" : ""}
                      </span>
                    </div>
                    <div className="bg-white p-2 rounded border border-purple-200 flex flex-col">
                      <span className="text-[10px] font-bold text-zinc-500 uppercase">
                        Test-/Abschlussfahrt (15m)
                      </span>
                      <span
                        className={`font-black mt-0.5 ${
                          myStats.b197AbschlussfahrtDone ? "text-green-700" : "text-amber-700"
                        }`}
                      >
                        {myStats.b197AbschlussfahrtDone
                          ? `Absolviert (${myStats.b197AbschlussfahrtMin} Min.) ✅`
                          : myStats.b197AbschlussfahrtMin > 0
                          ? `${myStats.b197AbschlussfahrtMin} / 15 Min.`
                          : "Noch offen"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Geleistete Fahrstunden */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-[#f7f5f0] p-2.5 rounded border border-zinc-200 flex flex-col">
                  <span className="font-bold text-orange-600">Übung</span>
                  <span className="font-semibold text-zinc-800 mt-0.5">
                    {formatLessonUnits(myStats.uebungMin)}
                  </span>
                </div>
                <div className="bg-[#f7f5f0] p-2.5 rounded border border-zinc-200 flex flex-col">
                  <span className="font-bold text-green-600">Überland (5)</span>
                  <span className="font-semibold text-zinc-800 mt-0.5">
                    {formatLessonUnits(myStats.ueberlandMin)}
                  </span>
                </div>
                <div className="bg-[#f7f5f0] p-2.5 rounded border border-zinc-200 flex flex-col">
                  <span className="font-bold text-blue-600">Autobahn (4)</span>
                  <span className="font-semibold text-zinc-800 mt-0.5">
                    {formatLessonUnits(myStats.autobahnMin)}
                  </span>
                </div>
                <div className="bg-[#f7f5f0] p-2.5 rounded border border-zinc-200 flex flex-col">
                  <span className="font-bold text-yellow-600">Nacht (3)</span>
                  <span className="font-semibold text-zinc-800 mt-0.5">
                    {formatLessonUnits(myStats.nachtMin)}
                  </span>
                </div>
              </div>

              {/* Eigene Fristen & Meilensteine */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-[#f7f5f0] p-3 rounded-lg border border-zinc-200">
                <div>
                  <span className="block text-[10px] font-bold text-zinc-500 uppercase">Bürgeramt</span>
                  <span className="font-bold text-zinc-900">
                    {formatDateGerman(ownStudentProfile.citizen_office_date)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-zinc-500 uppercase">
                    Theorie-Abschluss
                  </span>
                  <span className="font-bold text-zinc-900">
                    {formatDateGerman(ownStudentProfile.theory_completion_date)}
                    {ownStudentProfile.theory_completion_date && (
                      <span className="block text-[10px] font-normal text-purple-700">
                        Ablauf:{" "}
                        {formatDateGerman(
                          calculateTheoryExpiry(ownStudentProfile.theory_completion_date)
                        )}
                      </span>
                    )}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-zinc-500 uppercase">
                    Theorie bestanden
                  </span>
                  <span className="font-bold text-zinc-900">
                    {formatDateGerman(ownStudentProfile.theory_passed_date)}
                    {ownStudentProfile.theory_passed_date && (
                      <span className="block text-[10px] font-normal text-orange-700">
                        Ablauf:{" "}
                        {formatDateGerman(
                          calculatePracticalExpiry(ownStudentProfile.theory_passed_date)
                        )}
                      </span>
                    )}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-red-600 uppercase">
                    Zulassung Frist
                  </span>
                  <span className="font-bold text-zinc-900">
                    {formatDateGerman(ownStudentProfile.license_application_expiry)}
                  </span>
                </div>
              </div>
            </div>

            {/* Wochenkalender für Schüler */}
            <div className="max-w-7xl mx-auto bg-white p-4 sm:p-6 rounded-xl shadow-xl border border-zinc-200 overflow-x-auto">
              <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4">
                <div className="flex items-center gap-3">
                  <ListTodo className="text-yellow-600" size={24} />
                  <h2 className="text-xl font-bold text-zinc-900">DEIN WOCHENPLAN</h2>
                  <span className="bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full tracking-wider">
                    KW {currentKW}
                  </span>
                </div>

                <div className="flex items-center gap-2 bg-[#f4f2ec] p-1.5 rounded-lg border border-zinc-300">
                  <button
                    onClick={() => setWeekOffset(weekOffset - 1)}
                    className="p-2 hover:bg-zinc-200 rounded text-zinc-700 transition-colors flex items-center gap-1 text-xs font-bold"
                  >
                    <ChevronLeft size={16} /> Vorherige
                  </button>
                  <button
                    onClick={() => setWeekOffset(0)}
                    className="px-3 py-1.5 bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-800 rounded text-xs font-bold transition-colors"
                  >
                    Aktuelle Woche
                  </button>
                  <button
                    onClick={() => setWeekOffset(weekOffset + 1)}
                    className="p-2 hover:bg-zinc-200 rounded text-zinc-700 transition-colors flex items-center gap-1 text-xs font-bold"
                  >
                    Nächste <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              <div className="min-w-[850px] flex">
                {/* Zeitspalte */}
                <div className="w-20 shrink-0 flex flex-col">
                  <div className="h-[52px] mb-2 bg-[#f0ede6] border border-zinc-300 rounded flex items-center justify-center text-[10px] font-bold text-zinc-600 uppercase">
                    Zeit
                  </div>
                  {timeSlots.map((slotObj, sIdx) => (
                    <div
                      key={sIdx}
                      className={`flex items-center justify-center text-center border-r border-b ${
                        slotObj.isFullHour
                          ? "bg-[#f0ede6] border-zinc-300 text-zinc-900 font-black text-xs"
                          : "bg-[#faf8f5] border-zinc-200 text-zinc-400 font-normal text-[10px]"
                      }`}
                      style={{ height: "34px" }}
                    >
                      {slotObj.time}
                    </div>
                  ))}
                </div>

                {/* 7 Wochentage */}
                <div className="grid grid-cols-7 flex-1 gap-1">
                  {weekDays.map((day, dIdx) => {
                    const dateStr = formatDateString(day);
                    const daySlots = studentCalendarSlots.filter((s) => s.date === dateStr);
                    const isToday = formatDateString(new Date()) === dateStr;

                    return (
                      <div key={dIdx} className="flex flex-col">
                        <div
                          className={`text-center py-2 mb-2 rounded border flex flex-col justify-center gap-0.5 ${
                            isToday
                              ? "bg-yellow-500/20 border-yellow-500/60"
                              : "bg-[#f0ede6] border-zinc-300"
                          }`}
                          style={{ minHeight: "52px" }}
                        >
                          <p className="text-[11px] font-bold text-zinc-500 uppercase leading-tight">
                            {day.toLocaleDateString("de-DE", { weekday: "short" })}
                          </p>
                          <p
                            className={`text-xs font-black leading-tight ${
                              isToday ? "text-yellow-800" : "text-zinc-800"
                            }`}
                          >
                            {day.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}
                          </p>
                        </div>

                        <div className="relative flex flex-col bg-[#faf8f5] border border-zinc-300 rounded">
                          {timeSlots.map((slotObj, sIdx) => (
                            <div
                              key={sIdx}
                              className={`w-full border-b ${
                                slotObj.isFullHour
                                  ? "border-zinc-300 bg-[#f4f2ec]"
                                  : "border-zinc-200/80 bg-[#faf8f5]"
                              }`}
                              style={{ height: "34px" }}
                            />
                          ))}

                          {daySlots.map((slot) => {
                            const startMin = timeToMinutes(slot.start_time);
                            const endMin = timeToMinutes(slot.end_time);
                            const startOffsetMin = startMin - 7 * 60;
                            const slotIndex = startOffsetMin / 15;
                            const durationMin = Math.max(15, endMin - startMin);
                            const slotSpan = durationMin / 15;
                            const isCompact = durationMin <= 15;

                            const topPx = slotIndex * 34;
                            const heightPx = slotSpan * 34 - 2;

                            if (!slot.is_own) {
                              return (
                                <div
                                  key={slot.id}
                                  className="absolute left-1 right-1 px-2 py-1 rounded-lg z-10 bg-zinc-200/90 border border-zinc-300 text-zinc-600 flex items-center justify-center overflow-hidden"
                                  style={{
                                    top: `${topPx}px`,
                                    height: `${heightPx}px`,
                                  }}
                                >
                                  <span className="text-[10px] font-bold uppercase tracking-wider truncate">
                                    Belegt ({formatTime(slot.start_time)}–{formatTime(slot.end_time)})
                                  </span>
                                </div>
                              );
                            }

                            const design = getCardDesign(slot.car, slot.drive_type, isCompact);
                            const driveBadgeLabel =
                              slot.drive_type === "Prüfung"
                                ? "Prakt. Prüfung (55 Min.)"
                                : slot.drive_type === "Abschlussfahrt B197"
                                ? "B197 Testfahrt (15 Min.)"
                                : slot.drive_type;

                            if (isCompact) {
                              return (
                                <div
                                  key={slot.id}
                                  className={`absolute left-1 right-1 px-1.5 py-0.5 rounded z-20 flex items-center justify-between gap-1 ${design.borderStyle} ${design.bgStyle}`}
                                  style={{
                                    top: `${topPx}px`,
                                    height: `${heightPx}px`,
                                  }}
                                >
                                  <span
                                    className={`font-bold text-[9px] px-1 rounded shrink-0 ${design.timeTextBg}`}
                                  >
                                    {formatTime(slot.start_time)} - {formatTime(slot.end_time)}
                                  </span>
                                  <span className="font-black text-[10px] truncate">
                                    {driveBadgeLabel}
                                  </span>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={slot.id}
                                className={`absolute left-1 right-1 p-2 rounded-lg z-20 overflow-hidden flex flex-col justify-between ${design.borderStyle} ${design.bgStyle}`}
                                style={{
                                  top: `${topPx}px`,
                                  height: `${heightPx}px`,
                                }}
                              >
                                <div>
                                  <span
                                    className={`inline-block font-bold text-[10px] px-1.5 py-0.5 rounded mb-1 ${design.timeTextBg}`}
                                  >
                                    {formatTime(slot.start_time)} - {formatTime(slot.end_time)}
                                  </span>
                                  <p className="font-black text-sm truncate tracking-tight">
                                    Deine Fahrstunde
                                  </p>
                                  {slot.pickup_location && (
                                    <div className="inline-flex items-center gap-1 bg-black/30 text-yellow-300 font-bold text-[10px] px-1.5 py-0.5 rounded mt-1 truncate">
                                      <MapPin size={11} className="shrink-0 text-yellow-300" />
                                      <span className="truncate">{slot.pickup_location}</span>
                                    </div>
                                  )}
                                </div>

                                <div className="flex flex-wrap gap-1 mt-1">
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/40 text-white font-bold">
                                    {driveBadgeLabel}
                                  </span>
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/40 text-white font-bold">
                                    🚗 {slot.car}
                                    {slot.license_plate ? ` (${slot.license_plate})` : ""}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  // =========================================================================
  // ANSICHT 4: LEHRER-ANSICHT (Buzziol Fahrschule Verwaltung)
  // =========================================================================
  const selectedStudentObj = students.find((s) => String(s.id) === String(selectedStudent));
  const allowedCarsForCreate = getAllowedCarsForClass(selectedStudentObj?.license_class);
  const matchingVehiclesForCreate = getMatchingVehiclesForClass(selectedStudentObj?.license_class);
  const createMinuteOptions = driveType === "Prüfung" ? minutes5 : minutes15;

  const editStudentObj = students.find((s) => String(s.id) === String(editStudentId));
  const allowedCarsForEdit = getAllowedCarsForClass(editStudentObj?.license_class);
  const matchingVehiclesForEdit = getMatchingVehiclesForClass(editStudentObj?.license_class);
  const editMinuteOptions = editDriveType === "Prüfung" ? minutes5 : minutes15;
  const displayedStudents = getFilteredAndSortedStudents();
  const activeStudentsCount = students.filter((s) => !Boolean(s.is_completed)).length;
  const completedStudentsCount = students.filter((s) => Boolean(s.is_completed)).length;
  const nextFreeStudentNumber = getNextStudentNumber();

  return (
    <div className="min-h-screen bg-[#f7f5f0] text-zinc-900 p-4 font-sans pb-20">
      {/* Header */}
      <div className="max-w-6xl mx-auto mt-6 border-b-4 border-red-600 pb-4 mb-8 flex flex-col items-center relative">
        <button
          onClick={handleLogout}
          className="sm:absolute sm:right-0 sm:top-0 mb-3 sm:mb-0 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
          title="Abmelden"
        >
          <LogOut size={14} /> Abmelden
        </button>

        <img src="/logo.png" alt="Buzziol Fahrschule Logo" className="h-14 object-contain mb-2" />
        <p className="text-zinc-600 text-sm">Hallo Max! 👋 Lass uns fahren.</p>
      </div>

      {/* Eingabe-Formular */}
      <div className="max-w-md mx-auto bg-white p-6 rounded-xl shadow-xl border border-zinc-200 mb-8">
        <h2 className="text-lg font-bold mb-6 text-zinc-800 flex items-center gap-2">
          <CalendarDays className="text-yellow-600" size={20} />
          ZEITEN EINTRAGEN
        </h2>

        <div className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-zinc-500 mb-2 uppercase tracking-wide">
              Schüler auswählen
            </label>
            <div className="relative">
              <User className="absolute left-3 top-3 text-zinc-400" size={18} />
              <select
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-3 px-10 text-zinc-800 appearance-none focus:outline-none focus:border-yellow-600"
                value={selectedStudent}
                onChange={(e) => handleSelectStudentForAppointment(e.target.value)}
              >
                <option value="">-- Bitte wählen --</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.student_number ? `${formatStudentNumber(student.student_number)} · ` : ""}
                    {student.name} ({student.license_class || "Klasse B"})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wide">
                Fahrzeug (Kennzeichen)
              </label>
              {selectedStudentObj && (
                <span className="text-[10px] font-bold text-zinc-500">
                  {selectedStudentObj.license_class || "Klasse B"}:{" "}
                  {allowedCarsForCreate.length === 2
                    ? "Automatik & Schalter"
                    : `nur ${allowedCarsForCreate[0]}`}
                </span>
              )}
            </div>
            <div className="relative">
              <KeyRound className="absolute left-3 top-3 text-zinc-400" size={18} />
              {matchingVehiclesForCreate.length > 0 ? (
                <select
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-3 px-10 text-zinc-800 appearance-none focus:outline-none focus:border-yellow-600 font-medium"
                  value={
                    matchingVehiclesForCreate.some((v) => String(v.id) === String(selectedVehicleId))
                      ? selectedVehicleId
                      : matchingVehiclesForCreate[0].id
                  }
                  onChange={(e) => handleSelectVehicleForAppointment(e.target.value)}
                >
                  {matchingVehiclesForCreate.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.manufacturer} {v.model_type} – {v.license_plate} ({v.transmission})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-3 px-10 text-zinc-800 appearance-none focus:outline-none focus:border-yellow-600 disabled:opacity-70"
                  value={allowedCarsForCreate.includes(car) ? car : allowedCarsForCreate[0]}
                  disabled={Boolean(selectedStudentObj && allowedCarsForCreate.length === 1)}
                  onChange={(e) => setCar(e.target.value as "Automatik" | "Schalter")}
                >
                  {allowedCarsForCreate.map((c) => (
                    <option key={c} value={c}>
                      {c} (kein Fahrzeug angelegt)
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-500 mb-2 uppercase tracking-wide">
              Art der Fahrt
            </label>
            <div className="relative">
              <Car className="absolute left-3 top-3 text-zinc-400" size={18} />
              <select
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-3 px-10 text-zinc-800 appearance-none focus:outline-none focus:border-yellow-600"
                value={driveType}
                onChange={(e) => handleDriveTypeChange(e.target.value)}
              >
                <option value="Übungsfahrt">Übungsfahrt (Standard)</option>
                <option value="Überlandfahrt">Überlandfahrt (Sonderfahrt)</option>
                <option value="Autobahnfahrt">Autobahnfahrt (Sonderfahrt)</option>
                <option value="Nachtfahrt">Nachtfahrt (Sonderfahrt)</option>
                <option value="Abschlussfahrt B197">
                  B197 Schalt-Testfahrt / Abschlussfahrt (15 Min. – keine TÜV-Prüfung)
                </option>
                <option value="Prüfung">
                  Praktische Prüfung (TÜV / DEKRA – 55 Min. / 60 Min. Slot)
                </option>
              </select>
            </div>
            {driveType === "Abschlussfahrt B197" && (
              <p className="text-[11px] text-purple-800 font-semibold mt-1">
                Interne B197-Testfahrt auf Schaltwagen (15 Min., keine amtliche Prüfung).
              </p>
            )}
            {driveType === "Prüfung" && (
              <p className="text-[11px] text-red-700 font-semibold mt-1">
                Startpunkt in 5-Min.-Schritten wählbar · Belegt 60 Min. im Kalender, zählt in
                Statistiken als 55 Min.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-500 mb-2 uppercase tracking-wide">
              Startpunkt / Abholort
            </label>
            <div className="relative flex items-center bg-[#f4f2ec] border border-zinc-300 rounded-lg px-3 py-2.5 focus-within:border-yellow-600">
              <div className="w-8 h-6 flex items-center justify-center mr-2 shrink-0 bg-white rounded border border-zinc-200 overflow-hidden">
                <img
                  src={
                    pickupLocation === "Bahnhof (Netto)"
                      ? "/netto.png"
                      : pickupLocation === "Bahnhof (Rewe)"
                      ? "/rewe.png"
                      : "/logo.png"
                  }
                  alt="Symbol"
                  className="max-h-5 max-w-7 object-contain"
                />
              </div>
              <select
                className="w-full bg-transparent text-zinc-800 appearance-none focus:outline-none font-medium cursor-pointer"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
              >
                <option value="Fahrschule">Fahrschule</option>
                <option value="Bahnhof (Netto)">Bahnhof (Netto)</option>
                <option value="Bahnhof (Rewe)">Bahnhof (Rewe)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-500 mb-2 uppercase tracking-wide">
              Datum
            </label>
            <div className="relative">
              <CalendarIcon className="absolute left-3 top-3 text-zinc-400" size={18} />
              <input
                type="date"
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-3 pl-10 pr-2 text-zinc-800 focus:outline-none focus:border-yellow-600"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-zinc-500 mb-2 uppercase tracking-wide">
                Von {driveType === "Prüfung" ? "(5 Min.)" : ""}
              </label>
              <div className="grid grid-cols-2 gap-1">
                <select
                  className="bg-[#f4f2ec] border border-zinc-300 rounded-lg py-3 px-1 text-zinc-800 text-xs"
                  value={startHour}
                  onChange={(e) => handleStartHourChange(e.target.value)}
                >
                  {hours.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                <select
                  className="bg-[#f4f2ec] border border-zinc-300 rounded-lg py-3 px-1 text-zinc-800 text-xs text-center"
                  value={startMinute}
                  onChange={(e) => handleStartMinuteChange(e.target.value)}
                >
                  {createMinuteOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-500 mb-2 uppercase tracking-wide">
                Bis
              </label>
              <div className="grid grid-cols-2 gap-1">
                <select
                  className="bg-[#f4f2ec] border border-zinc-300 rounded-lg py-3 px-1 text-zinc-800 text-xs"
                  value={endHour}
                  onChange={(e) => setEndHour(e.target.value)}
                >
                  {hours.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                <select
                  className="bg-[#f4f2ec] border border-zinc-300 rounded-lg py-3 px-1 text-zinc-800 text-xs text-center"
                  value={endMinute}
                  onChange={(e) => setEndMinute(e.target.value)}
                >
                  {createMinuteOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <button
            onClick={handleSave}
            className="w-full mt-4 bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-bold py-3 rounded-lg transition-all active:scale-95 shadow-md"
          >
            ZEITEN SPEICHERN
          </button>

          {status && (
            <p
              className={`text-center text-sm font-semibold mt-4 ${
                status.includes("Fehler") || status.includes("Bitte")
                  ? "text-red-600"
                  : "text-green-600"
              }`}
            >
              {status}
            </p>
          )}
        </div>
      </div>

      {/* MASKE: SCHÜLER ANLEGEN & EINMALLINK ERSTELLEN */}
      <div className="max-w-md mx-auto bg-white p-6 rounded-xl shadow-xl border border-zinc-200 mb-8">
        <h2 className="text-sm font-bold mb-4 text-zinc-800 flex items-center gap-2">
          <Link2 className="text-yellow-600" size={18} />
          SCHÜLER ANLEGEN & EINMALLINK ERSTELLEN
        </h2>

        <form onSubmit={handleCreateStudentInviteLink} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Schülernummer (auto)
              </label>
              <input
                type="text"
                readOnly
                value={formatStudentNumber(nextFreeStudentNumber)}
                className="w-full bg-[#f0ede6] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-900 font-mono font-black text-sm cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Führerscheinklasse *
              </label>
              <select
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs font-bold focus:outline-none focus:border-yellow-600"
                value={inviteLicenseClassInput}
                onChange={(e) => setInviteLicenseClassInput(e.target.value)}
              >
                {LICENSE_CLASSES.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Vorname *
              </label>
              <input
                type="text"
                required
                placeholder="Vorname"
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm font-bold focus:outline-none focus:border-yellow-600"
                value={inviteFirstNameInput}
                onChange={(e) => setInviteFirstNameInput(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Nachname *
              </label>
              <input
                type="text"
                required
                placeholder="Nachname"
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm font-bold focus:outline-none focus:border-yellow-600"
                value={inviteLastNameInput}
                onChange={(e) => setInviteLastNameInput(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
              Geburtsdatum
            </label>
            <input
              type="date"
              className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600"
              value={inviteBirthDateInput}
              onChange={(e) => setInviteBirthDateInput(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="w-full bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-bold py-2.5 px-4 rounded-lg transition-all active:scale-95 shadow-md text-sm"
          >
            SCHÜLER ANLEGEN & EINMALLINK ERSTELLEN
          </button>
        </form>

        {inviteCreateStatus && (
          <p
            className={`text-xs font-semibold mt-3 text-center ${
              inviteCreateStatus.includes("Fehler") || inviteCreateStatus.includes("Bitte")
                ? "text-red-600"
                : "text-green-600"
            }`}
          >
            {inviteCreateStatus}
          </p>
        )}

        {generatedInviteUrl && (
          <div className="mt-4 bg-[#f7f5f0] border border-zinc-300 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black text-zinc-600 uppercase">
                Fertiger Einmallink ({generatedInviteLabel})
              </span>
              <button
                type="button"
                onClick={handleCopyGeneratedInviteUrl}
                className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold px-2.5 py-1 rounded inline-flex items-center gap-1"
              >
                {generatedLinkCopied ? (
                  <>
                    <Check size={12} className="text-green-400" /> Kopiert
                  </>
                ) : (
                  <>
                    <Link2 size={12} /> Kopieren
                  </>
                )}
              </button>
            </div>
            <input
              type="text"
              readOnly
              value={generatedInviteUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="w-full bg-white border border-zinc-300 rounded py-1.5 px-2 text-[11px] font-mono text-zinc-700"
            />
          </div>
        )}
      </div>

      {/* ERWEITERTE SCHÜLER-VERWALTUNG & PROFIL */}
      <div className="max-w-md mx-auto bg-white p-6 rounded-xl shadow-xl border border-zinc-200 mb-8">
        <h2 className="text-sm font-bold mb-4 text-zinc-800 flex items-center gap-2">
          <UserPlus className="text-zinc-500" size={18} />
          NEUEN SCHÜLER ANLEGEN & PROFIL
        </h2>

        <div className="space-y-3 mb-4">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Vorname *"
              className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600 font-bold"
              value={newFirstName}
              onChange={(e) => setNewFirstName(e.target.value)}
            />
            <input
              type="text"
              placeholder="Nachname *"
              className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600 font-bold"
              value={newLastName}
              onChange={(e) => setNewLastName(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
              Führerscheinklasse
            </label>
            <select
              className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs font-bold focus:outline-none focus:border-yellow-600"
              value={newLicenseClass}
              onChange={(e) => setNewLicenseClass(e.target.value)}
            >
              {LICENSE_CLASSES.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              placeholder="Geburtsdatum"
              className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600"
              value={newBirthDate}
              onChange={(e) => setNewBirthDate(e.target.value)}
            />
            <label className="flex items-center gap-2 bg-[#f4f2ec] border border-zinc-300 rounded-lg px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 text-yellow-600 rounded focus:ring-yellow-500"
                checked={newHasGlasses}
                onChange={(e) => setNewHasGlasses(e.target.checked)}
              />
              <span className="text-xs font-bold text-zinc-700 flex items-center gap-1">
                <Eye size={14} /> Sehhilfe
              </span>
            </label>
          </div>

          <label className="flex items-center gap-2 bg-[#f4f2ec] border border-zinc-300 rounded-lg px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 text-green-600 rounded focus:ring-green-500"
              checked={newIsCompleted}
              onChange={(e) => setNewIsCompleted(e.target.checked)}
            />
            <span className="text-xs font-bold text-zinc-700 flex items-center gap-1">
              <CheckCircle size={14} className="text-green-600" /> Ausbildung abgeschlossen (für
              Schnitt-Vergleich)
            </span>
          </label>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Straße"
              className="col-span-2 w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600"
              value={newStreetName}
              onChange={(e) => setNewStreetName(e.target.value)}
            />
            <input
              type="text"
              placeholder="Hausnr."
              className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600"
              value={newHouseNumber}
              onChange={(e) => setNewHouseNumber(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="PLZ"
              className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600"
              value={newPostalCode}
              onChange={(e) => setNewPostalCode(e.target.value)}
            />
            <input
              type="text"
              placeholder="Ort"
              className="col-span-2 w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
            />
          </div>

          <input
            type="text"
            placeholder="Arbeitsort / Schule"
            className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600"
            value={newSchoolWork}
            onChange={(e) => setNewSchoolWork(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Telefonnummer"
              className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
            />
            <input
              type="email"
              placeholder="E-Mail-Adresse"
              className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2 bg-[#f7f5f0] p-2 rounded-lg border border-zinc-200">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-zinc-600 uppercase">
                  Anmeldung Bürgeramt
                </label>
                <input
                  type="date"
                  className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                  value={newCitizenOfficeDate}
                  onChange={(e) => setNewCitizenOfficeDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-red-600 uppercase">
                  Zulassung bis
                </label>
                <input
                  type="date"
                  className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                  value={newLicenseExpiry}
                  onChange={(e) => setNewLicenseExpiry(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-zinc-600 uppercase">
                  Theorie-Abschluss
                </label>
                <input
                  type="date"
                  className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                  value={newTheoryCompletion}
                  onChange={(e) => setNewTheoryCompletion(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-zinc-600 uppercase">
                  Theorie bestanden
                </label>
                <input
                  type="date"
                  className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                  value={newTheoryPassedDate}
                  onChange={(e) => setNewTheoryPassedDate(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-green-700 uppercase">
                Praxis bestanden
              </label>
              <input
                type="date"
                className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                value={newPracticalPassedDate}
                onChange={(e) => setNewPracticalPassedDate(e.target.value)}
              />
            </div>
          </div>
          <textarea
            placeholder="Persönliche Notizen..."
            className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs focus:outline-none focus:border-yellow-600 resize-none h-16"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
          />

          <button
            onClick={handleAddStudent}
            className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-bold py-2.5 px-4 rounded-lg transition-colors text-sm"
          >
            SCHÜLER ANLEGEN
          </button>
        </div>

        {studentStatus && (
          <p
            className={`text-xs font-semibold mb-3 text-center ${
              studentStatus.includes("Fehler") || studentStatus.includes("Bitte")
                ? "text-red-600"
                : "text-green-600"
            }`}
          >
            {studentStatus}
          </p>
        )}

        {/* Schülerliste mit Suchfeld, Status-Filter, Sortierung und Einladungslink */}
        {students.length > 0 && (
          <div className="border-t border-zinc-200 pt-3 space-y-2.5">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 text-zinc-400" size={14} />
              <input
                type="text"
                placeholder="Suchen nach Nr. (#001), Name, Klasse..."
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-1.5 pl-8 pr-7 text-xs text-zinc-800 focus:outline-none focus:border-yellow-600"
                value={studentSearchQuery}
                onChange={(e) => setStudentSearchQuery(e.target.value)}
              />
              {studentSearchQuery && (
                <button
                  type="button"
                  onClick={() => setStudentSearchQuery("")}
                  className="absolute right-2 top-1.5 text-zinc-400 hover:text-zinc-700 p-0.5"
                  title="Suche löschen"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1 bg-[#f4f2ec] p-1 rounded-lg border border-zinc-200 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setStudentStatusFilter("all")}
                className={`py-1 px-2 rounded transition-colors ${
                  studentStatusFilter === "all"
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Alle ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setStudentStatusFilter("active")}
                className={`py-1 px-2 rounded transition-colors ${
                  studentStatusFilter === "active"
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Aktive ({activeStudentsCount})
              </button>
              <button
                type="button"
                onClick={() => setStudentStatusFilter("completed")}
                className={`py-1 px-2 rounded transition-colors ${
                  studentStatusFilter === "completed"
                    ? "bg-white text-green-800 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Fertig ({completedStudentsCount})
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide">
                Treffer ({displayedStudents.length})
              </p>
              <div className="flex items-center gap-1">
                <select
                  aria-label="Schüler sortieren nach"
                  className="bg-[#f4f2ec] border border-zinc-300 rounded px-2 py-1 text-[11px] font-bold text-zinc-800 focus:outline-none focus:border-yellow-600"
                  value={studentSortBy}
                  onChange={(e) => setStudentSortBy(e.target.value as StudentSortField)}
                >
                  <option value="student_number">Schülernummer</option>
                  <option value="last_name">Name (Nachname)</option>
                  <option value="first_name">Vorname</option>
                  <option value="expiry_date">Ablaufdatum (Zulassung / Th.-Prüf.)</option>
                </select>
                <button
                  type="button"
                  onClick={() => setStudentSortDir(studentSortDir === "asc" ? "desc" : "asc")}
                  className="bg-[#f4f2ec] hover:bg-zinc-200 border border-zinc-300 rounded px-2 py-1 text-[11px] font-bold text-zinc-800 inline-flex items-center gap-1 transition-colors"
                  title={
                    studentSortDir === "asc"
                      ? "Aufsteigend (klicken für Absteigend)"
                      : "Absteigend (klicken für Aufsteigend)"
                  }
                >
                  <ArrowUpDown size={12} />
                  {studentSortDir === "asc" ? "Auf" : "Ab"}
                </button>
              </div>
            </div>

            {displayedStudents.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-4 bg-[#f7f5f0] rounded-lg border border-zinc-200">
                Keine Schüler für diese Suche / Filterauswahl gefunden.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-0.5">
                {displayedStudents.map((student) => {
                  const badge = getLicenseClassBadge(student.license_class);
                  const relevantExpiry = getRelevantExpiryDate(student);
                  const isTheoryExpiry = Boolean(student.theory_passed_date);
                  const isLinked = Boolean(student.user_id);
                  return (
                    <div
                      key={student.id}
                      className="flex justify-between items-center bg-[#f7f5f0] px-3 py-2 rounded-lg border border-zinc-200 text-sm gap-2"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {student.student_number && (
                            <span className="bg-zinc-800 text-white font-mono text-[10px] px-1.5 py-0.5 rounded font-bold">
                              {formatStudentNumber(student.student_number)}
                            </span>
                          )}
                          <span className="font-semibold text-zinc-800">{student.name}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${badge.style}`}>
                            {badge.label}
                          </span>
                          {student.has_glasses && (
                            <span
                              className="bg-blue-100 text-blue-800 text-[10px] px-1.5 py-0.5 rounded font-bold"
                              title="Sehhilfe erforderlich"
                            >
                              👓 Brille
                            </span>
                          )}
                          {student.is_completed && (
                            <span
                              className="bg-green-100 text-green-800 text-[10px] px-1.5 py-0.5 rounded font-bold"
                              title="Ausbildung abgeschlossen"
                            >
                              ✅ Fertig
                            </span>
                          )}
                          {isLinked && (
                            <span
                              className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded font-bold"
                              title="Schüler-Login aktiv"
                            >
                              🔑 Login aktiv
                            </span>
                          )}
                        </div>
                        {relevantExpiry && (
                          <p className="text-[10px] text-zinc-500 font-semibold">
                            {isTheoryExpiry ? "Th.-Prüf. Ablauf:" : "Zulassung bis:"}{" "}
                            <span className={isTheoryExpiry ? "text-orange-700" : "text-red-700"}>
                              {formatDateGerman(relevantExpiry)}
                            </span>
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!isLinked && (
                          <button
                            onClick={() => handleCopyInviteLink(student)}
                            className="bg-zinc-200 hover:bg-zinc-300 text-zinc-800 px-2 py-1 rounded text-xs font-bold transition-colors flex items-center gap-1"
                            title="Einmal-Einladungslink für Schüler-Login kopieren"
                          >
                            {copiedInviteId === student.id ? (
                              <>
                                <Check size={12} className="text-green-700" /> Kopiert
                              </>
                            ) : (
                              <>
                                <Link2 size={12} /> Link
                              </>
                            )}
                          </button>
                        )}
                        <button
                          onClick={() => setViewingStudent(student)}
                          className="bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-900 px-2 py-1 rounded text-xs font-bold transition-colors flex items-center gap-1"
                          title="Profil anzeigen"
                        >
                          <User size={13} /> Profil
                        </button>
                        <button
                          onClick={() => handleDeleteStudent(student.id, student.name)}
                          className="text-red-500 hover:text-red-700 p-1 transition-colors"
                          title="Schüler löschen"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* FAHRZEUG-VERWALTUNG */}
      <div className="max-w-md mx-auto bg-white p-6 rounded-xl shadow-xl border border-zinc-200 mb-8">
        <h2 className="text-sm font-bold mb-4 text-zinc-800 flex items-center gap-2">
          <Car className="text-zinc-500" size={18} />
          NEUES FAHRZEUG ANLEGEN & FLOTTE
        </h2>

        <div className="space-y-3 mb-4">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Hersteller *
              </label>
              <input
                type="text"
                placeholder="z. B. Cupra"
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs font-bold focus:outline-none focus:border-yellow-600"
                value={newManufacturer}
                onChange={(e) => setNewManufacturer(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Typ *
              </label>
              <input
                type="text"
                placeholder="z. B. Leon"
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs font-bold focus:outline-none focus:border-yellow-600"
                value={newModelType}
                onChange={(e) => setNewModelType(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Farbe
              </label>
              <select
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs font-bold focus:outline-none focus:border-yellow-600"
                value={newVehicleColor}
                onChange={(e) => setNewVehicleColor(e.target.value)}
              >
                {VEHICLE_COLORS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Kraftstoff
              </label>
              <select
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs font-bold focus:outline-none focus:border-yellow-600"
                value={newFuelType}
                onChange={(e) => setNewFuelType(e.target.value)}
              >
                {FUEL_TYPES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Getriebe
              </label>
              <select
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs font-bold focus:outline-none focus:border-yellow-600"
                value={newTransmission}
                onChange={(e) => setNewTransmission(e.target.value)}
              >
                {TRANSMISSIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                Kennzeichen *
              </label>
              <input
                type="text"
                placeholder="z. B. LOS-BF 123"
                className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-3 text-zinc-800 text-xs font-bold uppercase focus:outline-none focus:border-yellow-600"
                value={newLicensePlate}
                onChange={(e) => setNewLicensePlate(e.target.value)}
              />
            </div>
          </div>

          <button
            onClick={handleAddVehicle}
            className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-bold py-2.5 px-4 rounded-lg transition-colors text-sm"
          >
            FAHRZEUG ANLEGEN
          </button>
        </div>

        {vehicleStatus && (
          <p
            className={`text-xs font-semibold mb-3 text-center ${
              vehicleStatus.includes("Fehler") || vehicleStatus.includes("Bitte")
                ? "text-red-600"
                : "text-green-600"
            }`}
          >
            {vehicleStatus}
          </p>
        )}

        {vehicles.length > 0 && (
          <div className="border-t border-zinc-200 pt-3 max-h-52 overflow-y-auto space-y-2">
            <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide mb-1">
              Vorhandene Fahrzeuge ({vehicles.length})
            </p>
            {vehicles.map((v) => (
              <div
                key={v.id}
                className="flex justify-between items-center bg-[#f7f5f0] px-3 py-2 rounded-lg border border-zinc-200 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`w-3 h-3 rounded-full border shrink-0 ${getVehicleColorSwatch(
                        v.color
                      )}`}
                      title={`Farbe: ${v.color}`}
                    />
                    <span className="font-bold text-zinc-900">
                      {v.manufacturer} {v.model_type}
                    </span>
                    <span className="bg-white border border-zinc-300 text-zinc-800 font-mono font-bold px-1.5 py-0.5 rounded text-[11px]">
                      {v.license_plate}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-600 flex items-center gap-2">
                    <span>Farbe: {v.color}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Fuel size={11} /> {v.fuel_type}
                    </span>
                    <span>·</span>
                    <span className="font-semibold text-zinc-800">{v.transmission}</span>
                  </div>
                </div>

                <button
                  onClick={() =>
                    handleDeleteVehicle(v.id, `${v.manufacturer} ${v.model_type} (${v.license_plate})`)
                  }
                  className="text-red-500 hover:text-red-700 p-1 transition-colors shrink-0"
                  title="Fahrzeug löschen"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* KALENDER */}
      <div className="max-w-7xl mx-auto bg-white p-4 sm:p-6 rounded-xl shadow-xl border border-zinc-200 overflow-x-auto">
        <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4">
          <div className="flex items-center gap-3">
            <ListTodo className="text-yellow-600" size={24} />
            <h2 className="text-xl font-bold text-zinc-900">15-MINUTEN KALENDER-RASTER</h2>
            <span className="bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full tracking-wider">
              KW {currentKW}
            </span>
          </div>

          {/* Wochen-Navigation */}
          <div className="flex items-center gap-2 bg-[#f4f2ec] p-1.5 rounded-lg border border-zinc-300">
            <button
              onClick={() => setWeekOffset(weekOffset - 1)}
              className="p-2 hover:bg-zinc-200 rounded text-zinc-700 transition-colors flex items-center gap-1 text-xs font-bold"
            >
              <ChevronLeft size={16} /> Vorherige
            </button>
            <button
              onClick={() => setWeekOffset(0)}
              className="px-3 py-1.5 bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-800 rounded text-xs font-bold transition-colors"
            >
              Aktuelle Woche
            </button>
            <button
              onClick={() => setWeekOffset(weekOffset + 1)}
              className="p-2 hover:bg-zinc-200 rounded text-zinc-700 transition-colors flex items-center gap-1 text-xs font-bold"
            >
              Nächste <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Tabellen-Raster */}
        <div className="min-w-[850px] flex">
          {/* Feste Zeitspalte links */}
          <div className="w-20 shrink-0 flex flex-col">
            <div className="h-[52px] mb-2 bg-[#f0ede6] border border-zinc-300 rounded flex items-center justify-center text-[10px] font-bold text-zinc-600 uppercase">
              Zeit
            </div>

            {timeSlots.map((slotObj, sIdx) => (
              <div
                key={sIdx}
                className={`flex items-center justify-center text-center border-r border-b ${
                  slotObj.isFullHour
                    ? "bg-[#f0ede6] border-zinc-300 text-zinc-900 font-black text-xs"
                    : "bg-[#faf8f5] border-zinc-200 text-zinc-400 font-normal text-[10px]"
                }`}
                style={{ height: "34px" }}
              >
                {slotObj.time}
              </div>
            ))}

            <div className="h-12 mt-2 bg-[#f0ede6] border border-zinc-300 rounded flex items-center justify-center text-[10px] font-bold text-zinc-700 uppercase">
              Gesamt
            </div>
          </div>

          {/* 7 Wochentage Spalten */}
          <div className="grid grid-cols-7 flex-1 gap-1">
            {weekDays.map((day, dIdx) => {
              const dateStr = formatDateString(day);
              const dayAppointments = appointments.filter((apt) => apt.date === dateStr);
              const isToday = formatDateString(new Date()) === dateStr;

              const expiringLicenses = students.filter(
                (student) =>
                  !student.theory_passed_date && student.license_application_expiry === dateStr
              );
              const expiringPractical = students.filter(
                (student) =>
                  student.theory_passed_date &&
                  calculatePracticalExpiry(student.theory_passed_date) === dateStr
              );
              const expiringTheories = students.filter(
                (student) =>
                  student.theory_completion_date &&
                  calculateTheoryExpiry(student.theory_completion_date) === dateStr
              );

              const hasAnyExpiry =
                expiringLicenses.length > 0 ||
                expiringPractical.length > 0 ||
                expiringTheories.length > 0;

              const totalDayMinutes = dayAppointments.reduce(
                (sum, apt) => sum + getAppointmentStatMinutes(apt),
                0
              );

              return (
                <div key={dIdx} className="flex flex-col">
                  {/* Tageskopf */}
                  <div
                    className={`text-center py-2 mb-2 rounded border flex flex-col justify-center gap-0.5 ${
                      hasAnyExpiry
                        ? "bg-red-100 border-red-500"
                        : isToday
                        ? "bg-yellow-500/20 border-yellow-500/60"
                        : "bg-[#f0ede6] border-zinc-300"
                    }`}
                    style={{ minHeight: "52px" }}
                  >
                    <p className="text-[11px] font-bold text-zinc-500 uppercase leading-tight">
                      {day.toLocaleDateString("de-DE", { weekday: "short" })}
                    </p>
                    <p
                      className={`text-xs font-black leading-tight ${
                        isToday ? "text-yellow-800" : "text-zinc-800"
                      }`}
                    >
                      {day.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}
                    </p>

                    {expiringLicenses.map((student, sIdx) => (
                      <span
                        key={`lic-${sIdx}`}
                        className="text-[9px] font-bold text-red-700 bg-red-200 px-1 rounded flex items-center justify-center gap-0.5 truncate"
                        title={`Zulassung läuft ab: ${student.name}`}
                      >
                        <AlertTriangle size={10} className="shrink-0" /> Zulassung: {student.name}
                      </span>
                    ))}

                    {expiringPractical.map((student, sIdx) => (
                      <span
                        key={`prac-${sIdx}`}
                        className="text-[9px] font-bold text-orange-800 bg-orange-200 px-1 rounded flex items-center justify-center gap-0.5 truncate"
                        title={`Theorieprüfung Ablauf (1 Jahr): ${student.name}`}
                      >
                        <AlertTriangle size={10} className="shrink-0" /> Th.Prüf. Ablauf:{" "}
                        {student.name}
                      </span>
                    ))}

                    {expiringTheories.map((student, sIdx) => (
                      <span
                        key={`theo-${sIdx}`}
                        className="text-[9px] font-bold text-purple-800 bg-purple-200 px-1 rounded flex items-center justify-center gap-0.5 truncate"
                        title={`Theorieausbildung Ablauf (2 Jahre): ${student.name}`}
                      >
                        <AlertTriangle size={10} className="shrink-0" /> Th.Ausb. Ablauf:{" "}
                        {student.name}
                      </span>
                    ))}
                  </div>

                  {/* Container für Slots und Termine */}
                  <div className="relative flex flex-col bg-[#faf8f5] border border-zinc-300 rounded">
                    {timeSlots.map((slotObj, sIdx) => (
                      <div
                        key={sIdx}
                        className={`w-full border-b ${
                          slotObj.isFullHour
                            ? "border-zinc-300 bg-[#f4f2ec]"
                            : "border-zinc-200/80 bg-[#faf8f5]"
                        }`}
                        style={{ height: "34px" }}
                      />
                    ))}

                    {dayAppointments.map((apt) => {
                      const startMin = timeToMinutes(apt.start_time);
                      const endMin = timeToMinutes(apt.end_time);

                      const startOffsetMin = startMin - 7 * 60;
                      const slotIndex = startOffsetMin / 15;
                      const durationMin = Math.max(15, endMin - startMin);
                      const slotSpan = durationMin / 15;
                      const isCompact = durationMin <= 15;

                      const topPx = slotIndex * 34;
                      const heightPx = slotSpan * 34 - 2;

                      const design = getCardDesign(apt.car, apt.drive_type, isCompact);
                      const linkedVehicle = vehicles.find(
                        (v) => String(v.id) === String(apt.vehicle_id)
                      );
                      const plateLabel = apt.license_plate || linkedVehicle?.license_plate;
                      const driveBadgeLabel =
                        apt.drive_type === "Prüfung"
                          ? "Prakt. Prüfung (55 Min.)"
                          : apt.drive_type === "Abschlussfahrt B197"
                          ? "B197 Testfahrt (15 Min.)"
                          : apt.drive_type;

                      if (isCompact) {
                        return (
                          <div
                            key={apt.id}
                            className={`group absolute left-1 right-1 px-1.5 py-0.5 rounded z-20 flex items-center justify-between gap-1 ${design.borderStyle} ${design.bgStyle}`}
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                            }}
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <span
                                className={`font-bold text-[9px] px-1 rounded shrink-0 ${design.timeTextBg}`}
                              >
                                {formatTime(apt.start_time)}
                              </span>
                              <span className="font-black text-[11px] truncate">
                                {apt.students?.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                onClick={() => openEditModal(apt)}
                                className="text-current opacity-80 hover:opacity-100 p-0.5"
                                title="Bearbeiten"
                              >
                                <Pencil size={11} />
                              </button>
                              <button
                                onClick={() => handleDelete(apt.id)}
                                className="text-current opacity-80 hover:opacity-100 p-0.5"
                                title="Löschen"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>

                            <div className="hidden group-hover:flex flex-col gap-0.5 absolute left-0 top-full mt-1 bg-zinc-900 text-white text-[10px] p-2 rounded-lg shadow-xl border border-zinc-700 z-40 min-w-[180px] pointer-events-none">
                              <span className="font-bold text-yellow-300">
                                {formatTime(apt.start_time)} - {formatTime(apt.end_time)} ·{" "}
                                {apt.students?.name}
                              </span>
                              <span>{driveBadgeLabel}</span>
                              <span>
                                🚗 {apt.car}
                                {plateLabel ? ` (${plateLabel})` : ""}
                              </span>
                              {apt.pickup_location && <span>📍 {apt.pickup_location}</span>}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={apt.id}
                          className={`absolute left-1 right-1 p-2 rounded-lg z-20 overflow-hidden flex flex-col justify-between ${design.borderStyle} ${design.bgStyle}`}
                          style={{
                            top: `${topPx}px`,
                            height: `${heightPx}px`,
                          }}
                        >
                          <div>
                            <div className="flex justify-between items-center mb-1">
                              <span
                                className={`font-bold text-[10px] px-1.5 py-0.5 rounded ${design.timeTextBg}`}
                              >
                                {formatTime(apt.start_time)} - {formatTime(apt.end_time)}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => openEditModal(apt)}
                                  className="text-current opacity-70 hover:opacity-100 p-0.5"
                                  title="Bearbeiten"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  onClick={() => handleDelete(apt.id)}
                                  className="text-current opacity-70 hover:opacity-100 p-0.5"
                                  title="Löschen"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                            <p className="font-black text-sm truncate tracking-tight">
                              {apt.students?.name}
                            </p>

                            {apt.pickup_location === "Fahrschule" ? (
                              <div className="inline-flex items-center bg-white/90 px-2 py-0.5 rounded mt-1 shadow-sm">
                                <img
                                  src="/logo.png"
                                  alt="Fahrschule Logo"
                                  className="h-4 object-contain"
                                />
                              </div>
                            ) : apt.pickup_location === "Bahnhof (Netto)" ? (
                              <div className="inline-flex items-center bg-white/90 px-2 py-0.5 rounded mt-1 shadow-sm">
                                <img
                                  src="/netto.png"
                                  alt="Netto Logo"
                                  className="h-4 object-contain"
                                />
                              </div>
                            ) : apt.pickup_location === "Bahnhof (Rewe)" ? (
                              <div className="inline-flex items-center bg-white/90 px-2 py-0.5 rounded mt-1 shadow-sm">
                                <img
                                  src="/rewe.png"
                                  alt="Rewe Logo"
                                  className="h-4 object-contain"
                                />
                              </div>
                            ) : (
                              apt.pickup_location && (
                                <div className="inline-flex items-center gap-1 bg-black/30 text-yellow-300 font-bold text-[10px] px-1.5 py-0.5 rounded mt-1 truncate">
                                  <MapPin size={11} className="shrink-0 text-yellow-300" />
                                  <span className="truncate">{apt.pickup_location}</span>
                                </div>
                              )
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1 mt-1">
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/40 text-white font-bold">
                              {driveBadgeLabel}
                            </span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/40 text-white font-bold">
                              🚗 {apt.car}
                              {plateLabel ? ` (${plateLabel})` : ""}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Fußzeile pro Tag */}
                  <div className="h-12 mt-2 bg-[#f0ede6] border border-zinc-300 rounded flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-bold text-zinc-500 uppercase leading-none">
                      Arbeitszeit
                    </span>
                    <span className="text-xs font-black text-zinc-900 mt-0.5">
                      {totalDayMinutes} Min.
                      {totalDayMinutes > 0 &&
                        ` (${(totalDayMinutes / 60).toFixed(1).replace(".", ",")} Std.)`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* SCHÜLER PROFIL MODAL (ANSICHT) */}
      {viewingStudent &&
        (() => {
          const stats = getStudentDrivingStats(viewingStudent.id);
          const completedAvg = getCompletedPracticeAverage();
          const uebungDiffMin = stats.uebungMin - completedAvg.avgUebungMin;
          const studentTf = getStudentTimeframes(viewingStudent);
          const tfAvgs = getTimeframeAverages();
          const classBadge = getLicenseClassBadge(viewingStudent.license_class);
          const isB197 = (viewingStudent.license_class || "Klasse B") === "Klasse B197";
          const schalterUnits = (stats.schalterTrainingMin / 45)
            .toFixed(1)
            .replace(".0", "")
            .replace(".", ",");
          const schalterTargetMet = stats.schalterTrainingMin >= 450;
          const isLinked = Boolean(viewingStudent.user_id);
          return (
            <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
              <div className="bg-white max-w-lg w-full p-6 rounded-xl shadow-2xl border border-zinc-300 relative max-h-[90vh] overflow-y-auto">
                <button
                  onClick={() => setViewingStudent(null)}
                  className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-700 p-1"
                >
                  <X size={20} />
                </button>

                <div className="flex items-center gap-3 mb-5">
                  <div className="w-12 h-12 bg-yellow-500/20 text-yellow-800 rounded-full flex items-center justify-center font-black text-xl">
                    {viewingStudent.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {viewingStudent.student_number && (
                        <span className="bg-zinc-800 text-white font-mono text-xs px-2 py-0.5 rounded font-bold">
                          {formatStudentNumber(viewingStudent.student_number)}
                        </span>
                      )}
                      <h2 className="text-xl font-bold text-zinc-900">{viewingStudent.name}</h2>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-bold ${classBadge.style}`}
                      >
                        {classBadge.label}
                      </span>
                      {viewingStudent.has_glasses && (
                        <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full font-bold">
                          👓 Sehhilfe erforderlich
                        </span>
                      )}
                      {viewingStudent.is_completed ? (
                        <span className="bg-green-100 text-green-800 text-xs px-2 py-0.5 rounded-full font-bold">
                          ✅ Ausbildung abgeschlossen
                        </span>
                      ) : (
                        <span className="bg-zinc-200 text-zinc-700 text-xs px-2 py-0.5 rounded-full font-bold">
                          Aktive Ausbildung
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Schüler-Login & Einmal-Einladungslink */}
                <div className="bg-white p-3 rounded-xl border border-zinc-200 mb-4 flex items-center justify-between gap-2 flex-wrap text-xs">
                  <div>
                    <span className="block text-[10px] font-bold text-zinc-500 uppercase">
                      Persönlicher Schüler-Zugang
                    </span>
                    {isLinked ? (
                      <span className="font-bold text-emerald-700">
                        🔑 Aktiviert (Schüler hat eigenen Login)
                      </span>
                    ) : (
                      <span className="font-bold text-zinc-700">
                        Noch nicht registriert (Einmal-Link bereit)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!isLinked && (
                      <button
                        type="button"
                        onClick={() => handleCopyInviteLink(viewingStudent)}
                        className="bg-zinc-800 hover:bg-zinc-700 text-white font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1"
                      >
                        {copiedInviteId === viewingStudent.id ? (
                          <>
                            <Check size={13} className="text-green-400" /> Link kopiert
                          </>
                        ) : (
                          <>
                            <Link2 size={13} /> Einladungslink kopieren
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRegenerateInvite(viewingStudent)}
                      className="bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1"
                      title="Neuen Einmal-Link erzeugen"
                    >
                      <RefreshCw size={12} /> Neuer Link
                    </button>
                  </div>
                </div>

                <div className="space-y-4 text-sm bg-[#f7f5f0] p-4 rounded-xl border border-zinc-200">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">
                        Geburtsdatum
                      </span>
                      <p className="font-semibold text-zinc-800">
                        {formatDateGerman(viewingStudent.birth_date)}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">
                        Telefon
                      </span>
                      <p className="font-semibold text-zinc-800 flex items-center gap-1">
                        <Phone size={13} /> {viewingStudent.phone || "Nicht angegeben"}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">
                        E-Mail
                      </span>
                      <p className="font-semibold text-zinc-800 flex items-center gap-1">
                        <Mail size={13} /> {viewingStudent.email || "Nicht angegeben"}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">
                        Adresse
                      </span>
                      <p className="font-semibold text-zinc-800 flex items-center gap-1">
                        <MapPinned size={13} />
                        {viewingStudent.street ||
                        viewingStudent.postal_code ||
                        viewingStudent.city
                          ? `${viewingStudent.street || ""}, ${
                              viewingStudent.postal_code || ""
                            } ${viewingStudent.city || ""}`
                          : "Nicht angegeben"}
                      </p>
                    </div>
                  </div>

                  <div>
                    <span className="block text-[10px] font-bold text-zinc-400 uppercase">
                      Arbeitsort / Schule
                    </span>
                    <p className="font-semibold text-zinc-800 flex items-center gap-1">
                      <Building2 size={13} />{" "}
                      {viewingStudent.school_or_workplace || "Nicht angegeben"}
                    </p>
                  </div>

                  {/* Fahrstunden-Übersicht */}
                  <div className="border-t border-zinc-200 pt-3">
                    <div className="flex justify-between items-center mb-2 gap-2 flex-wrap">
                      <span className="block text-[10px] font-bold text-zinc-600 uppercase">
                        Fahrstunden-Übersicht (à 45 Min.)
                      </span>
                      <span className="text-[11px] font-black text-zinc-900 bg-yellow-500/30 px-2 py-0.5 rounded">
                        Gesamt: {formatLessonUnits(stats.totalMin)}
                      </span>
                    </div>

                    {isB197 && (
                      <div className="bg-purple-50 border border-purple-200 rounded-lg p-2.5 mb-2 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black text-purple-900 uppercase tracking-wide">
                            B197 Schaltwagen-Nachweis
                          </span>
                          {schalterTargetMet && stats.b197AbschlussfahrtDone && (
                            <span className="bg-green-100 text-green-800 text-[10px] font-bold px-1.5 py-0.5 rounded">
                              Vollständig ✅
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="bg-white p-2 rounded border border-purple-200 flex flex-col">
                            <span className="text-[10px] font-bold text-zinc-500 uppercase">
                              Schalter (min. 10×45m)
                            </span>
                            <span
                              className={`font-black mt-0.5 ${
                                schalterTargetMet ? "text-green-700" : "text-purple-900"
                              }`}
                            >
                              {schalterUnits} / 10 Std. ({stats.schalterTrainingMin} Min.)
                              {schalterTargetMet ? " ✅" : ""}
                            </span>
                          </div>
                          <div className="bg-white p-2 rounded border border-purple-200 flex flex-col">
                            <span className="text-[10px] font-bold text-zinc-500 uppercase">
                              Test-/Abschlussfahrt (15m)
                            </span>
                            <span
                              className={`font-black mt-0.5 ${
                                stats.b197AbschlussfahrtDone ? "text-green-700" : "text-amber-700"
                              }`}
                            >
                              {stats.b197AbschlussfahrtDone
                                ? `Absolviert (${stats.b197AbschlussfahrtMin} Min.) ✅`
                                : stats.b197AbschlussfahrtMin > 0
                                ? `${stats.b197AbschlussfahrtMin} / 15 Min.`
                                : "Noch offen"}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="bg-white p-2.5 rounded border border-zinc-200 mb-2 flex items-center justify-between gap-2 text-xs">
                      {completedAvg.count > 0 ? (
                        <>
                          <div>
                            <span className="block text-[10px] font-bold text-zinc-500 uppercase">
                              Schnitt Übungsstunden ({completedAvg.count} abgeschl.)
                            </span>
                            <span className="font-bold text-zinc-800">
                              {formatLessonUnits(completedAvg.avgUebungMin)}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-black px-2 py-1 rounded ${
                              Math.round(uebungDiffMin) > 4
                                ? "bg-amber-100 text-amber-800"
                                : Math.round(uebungDiffMin) < -4
                                ? "bg-green-100 text-green-800"
                                : "bg-zinc-100 text-zinc-700"
                            }`}
                            title="Vergleich der Übungsstunden zum Schnitt abgeschlossener Schüler"
                          >
                            {formatDiffUnits(uebungDiffMin)}
                          </span>
                        </>
                      ) : (
                        <span className="text-[11px] text-zinc-500">
                          Noch keine abgeschlossenen Schüler für den Übungsstunden-Schnitt markiert.
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white p-2 rounded border border-zinc-200 flex justify-between items-center">
                        <span className="font-bold text-orange-600">Übung</span>
                        <span className="font-semibold text-zinc-800">
                          {formatLessonUnits(stats.uebungMin)}
                        </span>
                      </div>
                      <div className="bg-white p-2 rounded border border-zinc-200 flex justify-between items-center">
                        <span className="font-bold text-green-600">Überland (5)</span>
                        <span className="font-semibold text-zinc-800">
                          {formatLessonUnits(stats.ueberlandMin)}
                        </span>
                      </div>
                      <div className="bg-white p-2 rounded border border-zinc-200 flex justify-between items-center">
                        <span className="font-bold text-blue-600">Autobahn (4)</span>
                        <span className="font-semibold text-zinc-800">
                          {formatLessonUnits(stats.autobahnMin)}
                        </span>
                      </div>
                      <div className="bg-white p-2 rounded border border-zinc-200 flex justify-between items-center">
                        <span className="font-bold text-yellow-600">Nacht (3)</span>
                        <span className="font-semibold text-zinc-800">
                          {formatLessonUnits(stats.nachtMin)}
                        </span>
                      </div>
                    </div>
                    {stats.pruefungCount > 0 && (
                      <p className="text-[11px] font-bold text-red-600 mt-1.5">
                        Praktische Prüfungen (TÜV/DEKRA): {stats.pruefungCount} ({stats.pruefungMin}{" "}
                        Min. à 55 Min.)
                      </p>
                    )}
                  </div>

                  {/* Zeitlicher Rahmen */}
                  <div className="border-t border-zinc-200 pt-3">
                    <div className="flex justify-between items-center mb-2 gap-2 flex-wrap">
                      <span className="block text-[10px] font-bold text-zinc-600 uppercase flex items-center gap-1">
                        <Clock size={12} className="text-zinc-500" /> Zeitlicher Rahmen (in Monaten)
                      </span>
                      <span className="text-[10px] font-bold text-zinc-500">
                        Schüler vs. Ø Vergleich
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="bg-white p-2 rounded border border-zinc-200 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-zinc-800 block">
                            1. Theorie-Abschluss → Theorieprüfung
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            Ø Alle mit best. Theorie ({tfAvgs.t1Count}):{" "}
                            <strong>{formatMonths(tfAvgs.t1Avg)}</strong>
                          </span>
                        </div>
                        <span className="font-black text-zinc-900 bg-[#f4f2ec] px-2 py-1 rounded shrink-0">
                          {formatMonths(studentTf.theoryToExamMonths)}
                        </span>
                      </div>

                      <div className="bg-white p-2 rounded border border-zinc-200 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-zinc-800 block">
                            2. Erste Fahrstunde → 1. Praxisprüfung
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            Ø Abgeschlossen ({tfAvgs.t2Count}):{" "}
                            <strong>{formatMonths(tfAvgs.t2Avg)}</strong>
                            {studentTf.firstLessonDate &&
                              ` · Start: ${formatDateGerman(studentTf.firstLessonDate)}`}
                          </span>
                        </div>
                        <span className="font-black text-zinc-900 bg-[#f4f2ec] px-2 py-1 rounded shrink-0">
                          {formatMonths(studentTf.firstDriveToPracticalMonths)}
                        </span>
                      </div>

                      <div className="bg-white p-2 rounded border border-zinc-200 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-zinc-800 block">
                            3. Bürgeramt (Zulassung) → best. Praxisprüfung
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            Ø Abgeschlossen ({tfAvgs.t3Count}):{" "}
                            <strong>{formatMonths(tfAvgs.t3Avg)}</strong>
                          </span>
                        </div>
                        <span className="font-black text-zinc-900 bg-[#f4f2ec] px-2 py-1 rounded shrink-0">
                          {formatMonths(studentTf.registrationToPracticalMonths)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Meilensteine & Fristen */}
                  <div className="border-t border-zinc-200 pt-3 space-y-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="block text-[10px] font-bold text-zinc-600 uppercase">
                          Anmeldung Bürgeramt
                        </span>
                        <p className="font-bold text-zinc-900">
                          {formatDateGerman(viewingStudent.citizen_office_date)}
                        </p>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-red-600 uppercase">
                          Zulassung Frist
                        </span>
                        <p className="font-bold text-zinc-900">
                          {formatDateGerman(viewingStudent.license_application_expiry)}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="block text-[10px] font-bold text-zinc-600 uppercase">
                          Theorie-Abschluss
                        </span>
                        <p className="font-bold text-zinc-900">
                          {formatDateGerman(viewingStudent.theory_completion_date)}
                          {viewingStudent.theory_completion_date && (
                            <span className="text-purple-700 font-normal block text-[11px]">
                              Ablauf:{" "}
                              {formatDateGerman(
                                calculateTheoryExpiry(viewingStudent.theory_completion_date)
                              )}
                            </span>
                          )}
                        </p>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-zinc-600 uppercase">
                          Theorie bestanden
                        </span>
                        <p className="font-bold text-zinc-900">
                          {formatDateGerman(viewingStudent.theory_passed_date)}
                          {viewingStudent.theory_passed_date && (
                            <span className="text-orange-700 font-normal block text-[11px]">
                              Ablauf:{" "}
                              {formatDateGerman(
                                calculatePracticalExpiry(viewingStudent.theory_passed_date)
                              )}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-green-700 uppercase">
                        Praxis bestanden
                      </span>
                      <p className="font-bold text-zinc-900">
                        {formatDateGerman(viewingStudent.practical_passed_date)}
                      </p>
                    </div>
                  </div>

                  {viewingStudent.notes && (
                    <div className="border-t border-zinc-200 pt-3">
                      <span className="block text-[10px] font-bold text-zinc-400 uppercase">
                        Notizen
                      </span>
                      <p className="text-zinc-700 text-xs mt-1 whitespace-pre-wrap">
                        {viewingStudent.notes}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 mt-6">
                  <button
                    onClick={() => {
                      const s = viewingStudent;
                      const { first, last } = splitFullName(s.name);
                      const { street, number } = splitStreetAndNumber(s.street);
                      setEditFirstName(first);
                      setEditLastName(last);
                      setEditStreetName(street);
                      setEditHouseNumber(number);
                      setViewingStudent(null);
                      setEditStudentProfile({ ...s, license_class: s.license_class || "Klasse B" });
                    }}
                    className="w-full bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-bold py-2.5 rounded-lg text-sm transition-all shadow-md"
                  >
                    Profil bearbeiten
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* SCHÜLER PROFIL BEARBEITEN MODAL */}
      {editStudentProfile && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full p-6 rounded-xl shadow-2xl border border-zinc-300 relative">
            <button
              onClick={() => setEditStudentProfile(null)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-700 p-1"
            >
              <X size={20} />
            </button>

            <div className="flex items-center gap-2 mb-4">
              <h2 className="text-lg font-bold text-zinc-800 flex items-center gap-2">
                <Pencil className="text-yellow-600" size={18} />
                SCHÜLERPROFIL BEARBEITEN
              </h2>
              {editStudentProfile.student_number && (
                <span className="bg-zinc-800 text-white font-mono text-xs px-2 py-0.5 rounded font-bold">
                  {formatStudentNumber(editStudentProfile.student_number)}
                </span>
              )}
            </div>

            <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                    Vorname
                  </label>
                  <input
                    type="text"
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-3 text-zinc-800 text-sm font-bold"
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                    Nachname
                  </label>
                  <input
                    type="text"
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-3 text-zinc-800 text-sm font-bold"
                    value={editLastName}
                    onChange={(e) => setEditLastName(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                  Führerscheinklasse
                </label>
                <select
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-3 text-zinc-800 text-xs font-bold"
                  value={editStudentProfile.license_class || "Klasse B"}
                  onChange={(e) =>
                    setEditStudentProfile({ ...editStudentProfile, license_class: e.target.value })
                  }
                >
                  {LICENSE_CLASSES.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                    Geburtsdatum
                  </label>
                  <input
                    type="date"
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-2 text-zinc-800 text-xs"
                    value={editStudentProfile.birth_date || ""}
                    onChange={(e) =>
                      setEditStudentProfile({ ...editStudentProfile, birth_date: e.target.value })
                    }
                  />
                </div>
                <div className="flex items-center pt-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 text-yellow-600 rounded"
                      checked={editStudentProfile.has_glasses || false}
                      onChange={(e) =>
                        setEditStudentProfile({
                          ...editStudentProfile,
                          has_glasses: e.target.checked,
                        })
                      }
                    />
                    <span className="text-xs font-bold text-zinc-700">Sehhilfe</span>
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 bg-[#f4f2ec] border border-zinc-300 rounded px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 text-green-600 rounded"
                  checked={editStudentProfile.is_completed || false}
                  onChange={(e) =>
                    setEditStudentProfile({
                      ...editStudentProfile,
                      is_completed: e.target.checked,
                    })
                  }
                />
                <span className="text-xs font-bold text-zinc-700">Ausbildung abgeschlossen</span>
              </label>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                    Straße
                  </label>
                  <input
                    type="text"
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-3 text-zinc-800 text-xs"
                    value={editStreetName}
                    onChange={(e) => setEditStreetName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                    Hausnr.
                  </label>
                  <input
                    type="text"
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-3 text-zinc-800 text-xs"
                    value={editHouseNumber}
                    onChange={(e) => setEditHouseNumber(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase">PLZ</label>
                  <input
                    type="text"
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-2 text-zinc-800 text-xs"
                    value={editStudentProfile.postal_code || ""}
                    onChange={(e) =>
                      setEditStudentProfile({ ...editStudentProfile, postal_code: e.target.value })
                    }
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase">Ort</label>
                  <input
                    type="text"
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-2 text-zinc-800 text-xs"
                    value={editStudentProfile.city || ""}
                    onChange={(e) =>
                      setEditStudentProfile({ ...editStudentProfile, city: e.target.value })
                    }
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                  Arbeitsort / Schule
                </label>
                <input
                  type="text"
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-3 text-zinc-800 text-xs"
                  value={editStudentProfile.school_or_workplace || ""}
                  onChange={(e) =>
                    setEditStudentProfile({
                      ...editStudentProfile,
                      school_or_workplace: e.target.value,
                    })
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                    Telefon
                  </label>
                  <input
                    type="text"
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-2 text-zinc-800 text-xs"
                    value={editStudentProfile.phone || ""}
                    onChange={(e) =>
                      setEditStudentProfile({ ...editStudentProfile, phone: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                    E-Mail
                  </label>
                  <input
                    type="email"
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-2 text-zinc-800 text-xs"
                    value={editStudentProfile.email || ""}
                    onChange={(e) =>
                      setEditStudentProfile({ ...editStudentProfile, email: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2 bg-[#f7f5f0] p-2 rounded border border-zinc-200">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-600 uppercase">
                      Anmeldung Bürgeramt
                    </label>
                    <input
                      type="date"
                      className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                      value={editStudentProfile.citizen_office_date || ""}
                      onChange={(e) =>
                        setEditStudentProfile({
                          ...editStudentProfile,
                          citizen_office_date: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-red-600 uppercase">
                      Zulassung bis
                    </label>
                    <input
                      type="date"
                      className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                      value={editStudentProfile.license_application_expiry || ""}
                      onChange={(e) =>
                        setEditStudentProfile({
                          ...editStudentProfile,
                          license_application_expiry: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-600 uppercase">
                      Theorie-Abschluss
                    </label>
                    <input
                      type="date"
                      className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                      value={editStudentProfile.theory_completion_date || ""}
                      onChange={(e) =>
                        setEditStudentProfile({
                          ...editStudentProfile,
                          theory_completion_date: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-600 uppercase">
                      Theorie bestanden
                    </label>
                    <input
                      type="date"
                      className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                      value={editStudentProfile.theory_passed_date || ""}
                      onChange={(e) =>
                        setEditStudentProfile({
                          ...editStudentProfile,
                          theory_passed_date: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-green-700 uppercase">
                    Praxis bestanden
                  </label>
                  <input
                    type="date"
                    className="w-full bg-white border border-zinc-300 rounded py-1 px-1 text-zinc-800 text-xs mt-1"
                    value={editStudentProfile.practical_passed_date || ""}
                    onChange={(e) =>
                      setEditStudentProfile({
                        ...editStudentProfile,
                        practical_passed_date: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-500 uppercase">
                  Notizen
                </label>
                <textarea
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded py-2 px-3 text-zinc-800 text-xs resize-none h-16"
                  value={editStudentProfile.notes || ""}
                  onChange={(e) =>
                    setEditStudentProfile({ ...editStudentProfile, notes: e.target.value })
                  }
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  onClick={() => setEditStudentProfile(null)}
                  className="flex-1 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-bold py-2 rounded-lg text-sm"
                >
                  Abbrechen
                </button>
                <button
                  onClick={handleUpdateStudentProfile}
                  className="flex-1 bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-bold py-2 rounded-lg text-sm shadow-md"
                >
                  Speichern
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TERMIN BEARBEITEN MODAL */}
      {editingApt && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full p-6 rounded-xl shadow-2xl border border-zinc-300 relative">
            <button
              onClick={() => setEditingApt(null)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-700 p-1"
            >
              <X size={20} />
            </button>

            <h2 className="text-lg font-bold mb-6 text-zinc-800 flex items-center gap-2">
              <Pencil className="text-yellow-600" size={20} />
              TERMIN BEARBEITEN
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-500 mb-1 uppercase tracking-wide">
                  Schüler
                </label>
                <select
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600"
                  value={editStudentId}
                  onChange={(e) => handleSelectEditStudentForAppointment(e.target.value)}
                >
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.student_number ? `${formatStudentNumber(student.student_number)} · ` : ""}
                      {student.name} ({student.license_class || "Klasse B"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wide">
                    Fahrzeug (Kennzeichen)
                  </label>
                  {editStudentObj && (
                    <span className="text-[10px] font-bold text-zinc-500">
                      {editStudentObj.license_class || "Klasse B"}:{" "}
                      {allowedCarsForEdit.length === 2
                        ? "Automatik & Schalter"
                        : `nur ${allowedCarsForEdit[0]}`}
                    </span>
                  )}
                </div>
                {matchingVehiclesForEdit.length > 0 ? (
                  <select
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600 font-medium"
                    value={
                      matchingVehiclesForEdit.some((v) => String(v.id) === String(editVehicleId))
                        ? editVehicleId
                        : matchingVehiclesForEdit[0].id
                    }
                    onChange={(e) => handleSelectEditVehicleForAppointment(e.target.value)}
                  >
                    {matchingVehiclesForEdit.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.manufacturer} {v.model_type} – {v.license_plate} ({v.transmission})
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600 disabled:opacity-70"
                    value={allowedCarsForEdit.includes(editCar) ? editCar : allowedCarsForEdit[0]}
                    disabled={Boolean(editStudentObj && allowedCarsForEdit.length === 1)}
                    onChange={(e) => setEditCar(e.target.value as "Automatik" | "Schalter")}
                  >
                    {allowedCarsForEdit.map((c) => (
                      <option key={c} value={c}>
                        {c} (kein Fahrzeug angelegt)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-500 mb-1 uppercase tracking-wide">
                  Art der Fahrt
                </label>
                <select
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600"
                  value={editDriveType}
                  onChange={(e) => handleEditDriveTypeChange(e.target.value)}
                >
                  <option value="Übungsfahrt">Übungsfahrt (Standard)</option>
                  <option value="Überlandfahrt">Überlandfahrt (Sonderfahrt)</option>
                  <option value="Autobahnfahrt">Autobahnfahrt (Sonderfahrt)</option>
                  <option value="Nachtfahrt">Nachtfahrt (Sonderfahrt)</option>
                  <option value="Abschlussfahrt B197">
                    B197 Schalt-Testfahrt / Abschlussfahrt (15 Min. – keine TÜV-Prüfung)
                  </option>
                  <option value="Prüfung">
                    Praktische Prüfung (TÜV / DEKRA – 55 Min. / 60 Min. Slot)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-500 mb-1 uppercase tracking-wide">
                  Startpunkt / Abholort
                </label>
                <div className="relative flex items-center bg-[#f4f2ec] border border-zinc-300 rounded-lg px-3 py-2">
                  <div className="w-8 h-6 flex items-center justify-center mr-2 shrink-0 bg-white rounded border border-zinc-200 overflow-hidden">
                    <img
                      src={
                        editPickupLocation === "Bahnhof (Netto)"
                          ? "/netto.png"
                          : editPickupLocation === "Bahnhof (Rewe)"
                          ? "/rewe.png"
                          : "/logo.png"
                      }
                      alt="Symbol"
                      className="max-h-5 max-w-7 object-contain"
                    />
                  </div>
                  <select
                    className="w-full bg-transparent text-zinc-800 appearance-none focus:outline-none font-medium text-sm cursor-pointer"
                    value={editPickupLocation}
                    onChange={(e) => setEditPickupLocation(e.target.value)}
                  >
                    <option value="Fahrschule">Fahrschule</option>
                    <option value="Bahnhof (Netto)">Bahnhof (Netto)</option>
                    <option value="Bahnhof (Rewe)">Bahnhof (Rewe)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-500 mb-1 uppercase tracking-wide">
                  Datum
                </label>
                <input
                  type="date"
                  className="w-full bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2.5 px-3 text-zinc-800 text-sm focus:outline-none focus:border-yellow-600"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-zinc-500 mb-1 uppercase tracking-wide">
                    Von {editDriveType === "Prüfung" ? "(5 Min.)" : ""}
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    <select
                      className="bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-1 text-zinc-800 text-xs"
                      value={editStartHour}
                      onChange={(e) => handleEditStartHourChange(e.target.value)}
                    >
                      {hours.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    <select
                      className="bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-1 text-zinc-800 text-xs text-center"
                      value={editStartMinute}
                      onChange={(e) => handleEditStartMinuteChange(e.target.value)}
                    >
                      {editMinuteOptions.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-500 mb-1 uppercase tracking-wide">
                    Bis
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    <select
                      className="bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-1 text-zinc-800 text-xs"
                      value={editEndHour}
                      onChange={(e) => setEditEndHour(e.target.value)}
                    >
                      {hours.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    <select
                      className="bg-[#f4f2ec] border border-zinc-300 rounded-lg py-2 px-1 text-zinc-800 text-xs text-center"
                      value={editEndMinute}
                      onChange={(e) => setEditEndMinute(e.target.value)}
                    >
                      {editMinuteOptions.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 mt-6">
                <button
                  onClick={() => setEditingApt(null)}
                  className="flex-1 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-bold py-2.5 rounded-lg text-sm"
                >
                  Abbrechen
                </button>
                <button
                  onClick={handleUpdate}
                  className="flex-1 bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-bold py-2.5 rounded-lg text-sm shadow-md"
                >
                  Änderungen speichern
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}