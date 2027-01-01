export type Audience = "only_me" | "connections" | "department" | "branch" | "company" | "community" | "organization";
export type Space = "personal" | "professional";
export type PostKind = "post" | "achievement" | "recommendation";
export type Reaction = "like" | "love" | "celebrate" | "support" | "learned";
export type InterestKind = "hobby" | "sport" | "game" | "music" | "travel" | "other";
export type ItemKind = "education" | "course" | "certification" | "experience" | "project";
export type Category =
  | "sport" | "games" | "food" | "travel" | "outdoors" | "pets" | "arts" | "reading" | "technology" | "career" | "volunteering" | "other";
export type ReportTarget = "post" | "comment" | "community" | "profile" | "event" | "question" | "answer" | "article";

export type Person = { id: string; name: string; avatar: string | null; company: string; department: string | null; job_title: string | null };
export type Interest = { kind: InterestKind; name: string };
export type DirectoryPerson = Person & {
  nickname: string | null; branch: string | null; can_help: boolean; following: boolean; mine: boolean; skills: string[]; interests: Interest[];
};
export type ProfileItem = { kind: ItemKind; title: string; place: string | null; year: number | null };
export type Profile = Person & {
  nickname: string | null; bio: string | null; branch: string | null; city: string | null; state: string | null; mine: boolean;
  email: string | null; following: boolean; follows_me: boolean;
  /** Nulo quando a pessoa reservou a seção para uma audiência da qual quem lê não faz parte. */
  professional: { hired_on: string | null; can_help: boolean; help_topics: string | null; skills: string[]; items: ProfileItem[] } | null;
  personal: { interests: Interest[] } | null;
};
export type MyProfile = Profile & { privacy: { professional: Audience; personal: Audience; show_email: boolean } };

export type Media = { path: string; width: number; height: number; alt: string | null };
type PostBase = {
  id: string; author: Person; mine: boolean; space: Space; kind: PostKind; body: string; audience: Audience; status: "published" | "hidden";
  created_at: string; edited: boolean; community: { id: string; name: string; members_only: boolean } | null; media: Media[];
};
export type Post = PostBase & {
  reactions: Partial<Record<Reaction, number>>; my_reaction: Reaction | null; saved: boolean; comments: number;
  is_share: boolean; shared: PostBase | null;
};
export type SharedPost = PostBase;
export type Cursor = { at: string; id: string } | null;
export type FeedPage = { posts: Post[]; next: Cursor };
export type FeedQuery = { space?: Space; author?: string; community?: string; saved?: boolean };
export type Comment = {
  id: string; parent_id: string | null; body: string; created_at: string; author: Person; mine: boolean; likes: number; liked: boolean;
};

export type Community = {
  id: string; name: string; description: string; category: Category; cover: string | null; members_only: boolean; members: number;
  faces: { id: string; name: string; avatar: string | null }[]; role: "admin" | "member" | null;
};
export type CommunityDetail = Community & {
  rules: string | null; created_at: string; readable: boolean; people: (Person & { role: "admin" | "member" })[];
};
export type Attendance = "going" | "maybe" | "declined" | "waitlist";
export type EventItem = {
  id: string; title: string; category: Category; official: boolean; starts_at: string; ends_at: string; timezone: string; location: string; cover: string | null;
  /** "done" é o agendado cujo horário já terminou. */
  status: "draft" | "scheduled" | "cancelled" | "done"; started: boolean; capacity: number | null; audience: Audience; company: string;
  community: { id: string; name: string; members_only: boolean } | null; going: number; maybe: number; waitlist: number;
  mine: Attendance | null; promoted: boolean; changed: boolean; faces: { id: string; name: string; avatar: string | null }[];
};
export type EventDetail = EventItem & {
  description: string; rules: string | null; cancel_reason: string | null; organizer: Person | null; organizing: boolean;
  can_edit: boolean; can_cancel: boolean; can_answer: boolean; position: number; people: (Person & { status: Attendance })[];
};
export type EventPage = { events: EventItem[]; next: Cursor };
export type Report = {
  id: string; target_type: ReportTarget; target_id: string; reason: string; details: string | null; evidence: string; status: string;
  created_at: string; decided_at: string | null; justification: string | null; owner: string; reporter: string; media: string[];
  files: { id: string; name: string; mime: string }[];
};
