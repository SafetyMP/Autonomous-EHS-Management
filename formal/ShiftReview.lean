/- This model assumes a single action, sequential writes and a validated, authorized
   event stream. The two optional stamps are the last supporting revisions. -/
namespace ShiftReview

structure Packet where
  revision : Nat := 0
  day : Option Nat := none
  night : Option Nat := none
  concerns : List String := []
  reviewed : Bool := false

def ready (s : Packet) : Bool :=
  s.revision != 0 && s.day == some s.revision && s.night == some s.revision &&
    s.concerns.isEmpty

inductive Entry where
  | scope
  | day
  | night
  | concern (ref : String)
  | resolve (ref : String)
  | review

def step (s : Packet) : Entry → Packet
  | .scope => { revision := s.revision + 1, concerns := s.concerns }
  | .day => { s with day := some s.revision, reviewed := false }
  | .night => { s with night := some s.revision, reviewed := false }
  | .concern ref => { s with concerns := ref :: s.concerns, reviewed := false }
  | .resolve ref => { s with concerns := s.concerns.erase ref, reviewed := false }
  | .review => { s with reviewed := ready s }

theorem scope_reopens (s : Packet) :
    (step s .scope).reviewed = false ∧ ready (step s .scope) = false ∧
    (step s .scope).concerns = s.concerns := by simp [step, ready]

theorem review_requires_current_pair (s : Packet) (e : Entry)
    (h : (step s e).reviewed = true) :
    s.day = some s.revision ∧ s.night = some s.revision ∧ s.concerns = [] := by
  cases e <;> simp [step, ready] at h
  exact ⟨h.1.1.2, h.1.2, h.2⟩

theorem retains_unresolved (s : Packet) (ref : String) (events : List Entry)
    (h : ref ∈ s.concerns) (noResolution : Entry.resolve ref ∉ events) :
    ref ∈ (events.foldl step s).concerns := by
  induction events generalizing s with
  | nil => exact h
  | cons head tail ih =>
    simp at noResolution
    apply ih _ _ noResolution.2
    cases head with
    | resolve other =>
      simp at noResolution
      simpa [step, List.mem_erase_of_ne noResolution.1] using h
    | _ => simp [step, h]

end ShiftReview
