export type MenuItem = {
  id: string;
  name: string;
  description?: string;
  category?: string;
};

export type MenuTemplate = {
  id: number;
  name: string;
  items: MenuItem[];
  createdAt: string;
};

export type EventForm = {
  id: number;
  slug: string;
  eventId: string;
  title: string;
  items: MenuItem[];
  source: "pdf" | "template";
  createdAt: string;
};

export type Submission = {
  id: number;
  formId: number;
  eventId: string;
  guestName: string;
  guestEmail: string;
  selections: MenuItem[];
  notes: string;
  tripleseatStatus: string;
  tripleseatDetail: string;
  emailStatus: string;
  emailDetail: string;
  createdAt: string;
};
