export type MenuItem = {
  id: string;
  name: string;
  description?: string;
  category?: string;
  /** ID of the matching item in Tripleseat Settings → Menus, used for Menu Selections writes. */
  tripleseatItemId?: string;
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
  googleFormId: string | null;
  googleFormUrl: string | null;
};

export type Submission = {
  id: number;
  formId: number;
  eventId: string;
  selections: MenuItem[];
  notes: string;
  tripleseatStatus: string;
  tripleseatDetail: string;
  emailStatus: string;
  emailDetail: string;
  createdAt: string;
};
