export interface CarItem {
  id: number;
  slug: string;
  brand: string;
  model: string;
  variant: string;
  categoryId: number | null;
  categoryName: string;
  manufacturingYear: number;
  engineCc: number;
  cylinders: number;
  power: string;
  torque: string;
  fuelType: string;
  mileage: string;
  transmission: string;
  kmDriven: number;
  ownership: string;
  exteriorColor: string;
  interiorColor: string;
  bodyType: string;
  doors: number;
  seatingCapacity: number;
  registrationNumber: string;
  insuranceStatus: string;
  rcStatus: string;
  carCondition: string;
  serviceHistory: string;
  fixedPrice: number;
  discountedPrice: number | null;
  descriptionHtml: string;
  features: string[];
  images: string[];
  status: string;
  isFeatured: boolean;
  vendorId: number | null;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SiteContentData {
  settings: {
    company_profile?: {
      companyName: string;
      proprietorName: string;
      tagline: string;
      secondaryTagline: string;
      city: string;
      address: string;
      website: string;
      email: string;
      primaryPhone: string;
      secondaryPhone: string;
      workingHours: string;
    };
    about_us?: {
      headline: string;
      story: string;
      highlights: string[];
      yearsExperience: string;
      carsDelivered: string;
      happyFamilies: string;
    };
    whatsapp_config?: {
      enabled: boolean;
      whatsappNumber: string;
      secondaryNumber: string;
      defaultGreeting: string;
      buttonLabel: string;
    };
    social_links?: {
      facebook: string;
      instagram: string;
      youtube: string;
      googleMaps: string;
    };
  };
  banners: Array<{
    id: number;
    title: string;
    subtitle: string;
    highlight_badge: string;
    cta_text: string;
    cta_link: string;
    image_url: string;
    sort_order: number;
    is_active: number;
  }>;
  offers: Array<{
    id: number;
    title: string;
    subtitle: string;
    badge_text: string;
    discount_label: string;
    image_url: string;
    cta_text: string;
    cta_link: string;
    show_as_popup: number;
    is_active: number;
    valid_until: string;
  }>;
  categories: Array<{
    id: number;
    name: string;
    slug: string;
    icon: string;
    description: string;
  }>;
  gallery: Array<{
    id: number;
    title: string;
    category: string;
    image_url: string;
    caption: string;
  }>;
  coupons: Array<{
    id: number;
    code: string;
    title: string;
    discount_type: string;
    discount_value: number;
    min_car_price: number;
    valid_until: string;
  }>;
  notifications: Array<{
    id: number;
    title: string;
    body: string;
    segment: string;
    priority: string;
    created_at: string;
  }>;
  featureFlags: Record<string, boolean>;
  versionConfig?: {
    platform: string;
    current_version: string;
    min_required_version: string;
    force_update: number;
    update_message: string;
    release_notes: string;
  };
}
