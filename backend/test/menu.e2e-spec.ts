import { INestApplication } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { AddOnGroup } from "../src/addons/schemas/addon-group.schema";
import { AddOnOption } from "../src/addons/schemas/addon-option.schema";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { OtpChallenge } from "../src/auth/schemas/otp-challenge.schema";
import { RefreshSession } from "../src/auth/schemas/refresh-session.schema";
import { PasswordService } from "../src/auth/services/password.service";
import { Category } from "../src/categories/schemas/category.schema";
import { AccountStatus, Role } from "../src/common/enums/role.enum";
import { seedMenuData } from "../src/scripts/seed-menu";
import { Model } from "mongoose";
import { CategoryDocument } from "../src/categories/schemas/category.schema";
import { ProductDocument } from "../src/products/schemas/product.schema";
import { AddOnGroupDocument } from "../src/addons/schemas/addon-group.schema";
import { AddOnOptionDocument } from "../src/addons/schemas/addon-option.schema";
import { EMAIL_PROVIDER_TOKEN, EmailProvider } from "../src/email/email-provider.interface";
import { Product } from "../src/products/schemas/product.schema";
import { User } from "../src/users/schemas/user.schema";
import { UsersService } from "../src/users/users.service";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("House Of Munch Phase 5.3 Menu Management APIs (e2e)", () => {
  const originalEnv = { ...process.env };
  const ACCESS_SECRET = "x".repeat(64);
  const REFRESH_SECRET = "y".repeat(64);

  let app: INestApplication;
  let userModel: InMemoryModel;
  let otpModel: InMemoryModel;
  let sessionModel: InMemoryModel;
  let categoryModel: InMemoryModel;
  let productModel: InMemoryModel;
  let groupModel: InMemoryModel;
  let optionModel: InMemoryModel;

  let adminCookie: string;
  let managerCookie: string;
  let customerCookie: string;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      MONGODB_URI: "",
      FRONTEND_URL: "http://localhost:5173",
      CUSTOMER_APP_URL: "http://localhost:5173",
      ADMIN_APP_URL: "http://localhost:5173",
      JWT_ACCESS_SECRET: ACCESS_SECRET,
      JWT_REFRESH_SECRET: REFRESH_SECRET,
      JWT_ACCESS_TTL: "15m",
      JWT_REFRESH_TTL: "7d",
      COOKIE_SECURE: "false",
      COOKIE_SAME_SITE: "lax",
    };

    userModel = new InMemoryModel(["email", "phone"]);
    otpModel = new InMemoryModel();
    sessionModel = new InMemoryModel(["sessionId"]);
    categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    productModel = new InMemoryModel(["slug"]);
    groupModel = new InMemoryModel();
    optionModel = new InMemoryModel();

    const mockEmailProvider: EmailProvider = {
      isConfigured: () => false,
      sendTransactionalEmail: async () => undefined,
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ignoreEnvFile: true, skipDatabase: true })],
    })
      .overrideProvider(getModelToken(User.name))
      .useValue(userModel)
      .overrideProvider(getModelToken(OtpChallenge.name))
      .useValue(otpModel)
      .overrideProvider(getModelToken(RefreshSession.name))
      .useValue(sessionModel)
      .overrideProvider(getModelToken(Category.name))
      .useValue(categoryModel)
      .overrideProvider(getModelToken(Product.name))
      .useValue(productModel)
      .overrideProvider(getModelToken(AddOnGroup.name))
      .useValue(groupModel)
      .overrideProvider(getModelToken(AddOnOption.name))
      .useValue(optionModel)
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const usersService = app.get(UsersService);
    const passwordService = app.get(PasswordService);

    await usersService.createStaffAccount({
      name: "Admin Owner",
      email: "admin@houseofmunch.in",
      passwordHash: await passwordService.hash("AdminStrongPass123!"),
      role: Role.ADMIN,
    });
    await usersService.createStaffAccount({
      name: "Shift Manager",
      email: "manager@houseofmunch.in",
      passwordHash: await passwordService.hash("ManagerStrongPass123!"),
      role: Role.MANAGER,
    });
    await userModel.create({
      name: "Verified Customer",
      email: "customer@example.in",
      phone: "+919876543210",
      passwordHash: await passwordService.hash("CustomerPass123!"),
      role: Role.CUSTOMER,
      permissions: [],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });

    const server = app.getHttpServer();
    const adminLogin = await request(server)
      .post("/api/v1/auth/admin/login")
      .send({ email: "admin@houseofmunch.in", password: "AdminStrongPass123!" })
      .expect(200);
    adminCookie = `hom_access=${extractCookie(adminLogin.headers["set-cookie"], "hom_access")}`;

    const mgrLogin = await request(server)
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "ManagerStrongPass123!" })
      .expect(200);
    managerCookie = `hom_access=${extractCookie(mgrLogin.headers["set-cookie"], "hom_access")}`;

    const custLogin = await request(server)
      .post("/api/v1/auth/customer/login")
      .send({ email: "customer@example.in", password: "CustomerPass123!" })
      .expect(200);
    customerCookie = `hom_access=${extractCookie(custLogin.headers["set-cookie"], "hom_access")}`;
  });

  afterEach(async () => {
    if (app) await app.close();
    process.env = { ...originalEnv };
  });

  it("enforces strict RBAC on Admin menu routes (401 unauth, 403 customer/manager)", async () => {
    const server = app.getHttpServer();

    await request(server).get("/api/v1/admin/categories").expect(401);
    await request(server).post("/api/v1/admin/categories").send({ name: "Pizza" }).expect(401);
    await request(server)
      .post("/api/v1/admin/products")
      .send({ name: "Margherita", categoryId: "pizza", description: "Cheese", price: 299 })
      .expect(401);

    await request(server)
      .post("/api/v1/admin/categories")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerCookie])
      .send({ name: "Pizza" })
      .expect(403);
    await request(server)
      .post("/api/v1/admin/categories")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({ name: "Pizza" })
      .expect(403);
    await request(server)
      .get("/api/v1/admin/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerCookie])
      .expect(403);
  });

  it("handles full Category, Product, and Add-On CRUD, validation, search/pagination/filtering, public visibility, and safe deletion", async () => {
    const server = app.getHttpServer();

    // Create two categories as Admin
    const burgersCat = await request(server)
      .post("/api/v1/admin/categories")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Burgers",
        displayName: "Gourmet Burgers",
        description: "Juicy smashed patties",
        image: "hotCrunchBurger",
        displayOrder: 2,
      })
      .expect(201);
    expect(burgersCat.body).toMatchObject({
      id: "burgers",
      slug: "burgers",
      name: "Burgers",
      active: true,
      displayOrder: 2,
    });

    const pizzaCat = await request(server)
      .post("/api/v1/admin/categories")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Pizza",
        displayName: "Wood-fired Pizza",
        image: "margherita",
        displayOrder: 1,
      })
      .expect(201);

    // Duplicate category name/slug rejected with 409
    await request(server)
      .post("/api/v1/admin/categories")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ name: "pizza" })
      .expect(409);

    // Reject invalid category order or invalid product ref/price
    await request(server)
      .post("/api/v1/admin/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Broken Ref Dish",
        categoryId: "non-existent",
        description: "Test",
        price: 199,
      })
      .expect(400);

    await request(server)
      .post("/api/v1/admin/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Negative Price",
        categoryId: "burgers",
        description: "Test",
        price: -10,
      })
      .expect(400);

    await request(server)
      .post("/api/v1/admin/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Bad Discount",
        categoryId: "burgers",
        description: "Test",
        price: 200,
        discountedPrice: 200,
      })
      .expect(400);

    // Create products
    const smash = await request(server)
      .post("/api/v1/admin/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Double Smash Melt",
        categoryId: "burgers",
        description: "Seared double patties with aged cheddar",
        price: 349,
        discountedPrice: 299,
        veg: false,
        featured: true,
        badge: "Best Seller",
        image: "smashBurger",
        gallery: ["smashBurger", "hotCrunchBurger"],
        prepMinutes: 18,
      })
      .expect(201);

    const margherita = await request(server)
      .post("/api/v1/admin/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Charred Basil Margherita",
        categoryId: pizzaCat.body._id,
        description: "San Marzano tomato & fresh mozzarella",
        price: 399,
        veg: true,
        featured: false,
        image: "margherita",
        prepMinutes: 20,
        pairsWith: ["double-smash-melt"],
      })
      .expect(201);

    // Duplicate product slug -> 409
    await request(server)
      .post("/api/v1/admin/products")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Double Smash Melt Copy",
        slug: "double-smash-melt",
        categoryId: "burgers",
        description: "Dup",
        price: 199,
      })
      .expect(409);

    // Add-on groups & options + selection limit checks
    await request(server)
      .post(`/api/v1/admin/products/${smash.body.slug}/addons/groups`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ name: "Invalid Required", required: true, minSelections: 0, maxSelections: 1 })
      .expect(400);

    const groupRes = await request(server)
      .post(`/api/v1/admin/products/${smash.body.slug}/addons/groups`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Extra Cheese & Toppings",
        required: false,
        minSelections: 0,
        maxSelections: 2,
      })
      .expect(201);

    await request(server)
      .post(`/api/v1/admin/addons/groups/${groupRes.body._id}/options`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ name: "Bad Price", price: -5 })
      .expect(400);

    const opt1 = await request(server)
      .post(`/api/v1/admin/addons/groups/${groupRes.body._id}/options`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ name: "Extra Aged Cheddar", shortName: "Cheddar", price: 45, displayOrder: 1 })
      .expect(201);

    const opt2 = await request(server)
      .post(`/api/v1/admin/addons/groups/${groupRes.body._id}/options`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        name: "Truffle Mayo",
        price: 55,
        available: false,
        displayOrder: 2,
      })
      .expect(201);

    // Public endpoints work unauthenticated & respect active/availability + ordering + pagination
    const pubCats = await request(server).get("/api/v1/menu/categories").expect(200);
    expect(pubCats.body.map((c: { slug: string }) => c.slug)).toEqual(["pizza", "burgers"]);
    expect(pubCats.body[0].itemCount).toBe(1);
    expect(pubCats.body[1].itemCount).toBe(1);

    const pubProducts = await request(server)
      .get("/api/v1/menu/products?page=1&limit=1&sort=price_asc")
      .expect(200);
    expect(pubProducts.body.total).toBe(2);
    expect(pubProducts.body.totalPages).toBe(2);
    expect(pubProducts.body.items).toHaveLength(1);
    expect(pubProducts.body.items[0].slug).toBe("double-smash-melt");
    // Only available add-ons visible publicly
    expect(pubProducts.body.items[0].addOns).toHaveLength(1);
    expect(pubProducts.body.items[0].addOns[0].name).toBe("Extra Aged Cheddar");

    // Search & veg filter
    const vegOnly = await request(server)
      .get("/api/v1/menu/products?veg=true&search=basil")
      .expect(200);
    expect(vegOnly.body.total).toBe(1);
    expect(vegOnly.body.items[0].slug).toBe("charred-basil-margherita");

    // Admin sees both available and unavailable add-on options
    const adminAddons = await request(server)
      .get(`/api/v1/admin/products/${smash.body.slug}/addons`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(adminAddons.body.addOns).toHaveLength(2);

    // Public add-on endpoint exposes only available options
    const pubAddons = await request(server)
      .get(`/api/v1/menu/products/${smash.body.slug}/addons`)
      .expect(200);
    expect(pubAddons.body.addOns).toHaveLength(1);
    expect(opt1.body.id).toBeTruthy();
    expect(opt2.body.id).toBeTruthy();

    // Disabling Burgers category hides Double Smash Melt from public endpoints
    await request(server)
      .patch("/api/v1/admin/categories/burgers/status")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ active: false })
      .expect(200);

    await request(server).get("/api/v1/menu/categories/burgers").expect(404);
    await request(server).get("/api/v1/menu/products/double-smash-melt").expect(404);
    await request(server).get("/api/v1/menu/products/double-smash-melt/addons").expect(404);

    // Re-enable category and disable only product availability -> remains publicly visible as Sold Out (available: false)
    await request(server)
      .patch("/api/v1/admin/categories/burgers/status")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ active: true })
      .expect(200);
    await request(server)
      .patch("/api/v1/admin/products/double-smash-melt/availability")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ available: false })
      .expect(200);
    const soldOutPublic = await request(server)
      .get("/api/v1/menu/products/double-smash-melt")
      .expect(200);
    expect(soldOutPublic.body.available).toBe(false);

    // Category deletion refused (409) while product exists
    await request(server)
      .delete("/api/v1/admin/categories/burgers")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(409);

    // Deleting product cascades add-ons and cleans up pairsWith references
    await request(server)
      .delete("/api/v1/admin/products/double-smash-melt")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(groupModel.items).toHaveLength(0);
    expect(optionModel.items).toHaveLength(0);

    const margheritaAfter = await request(server)
      .get(`/api/v1/admin/products/${margherita.body.slug}`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(margheritaAfter.body.pairsWith).toEqual([]);

    // Category deletion succeeds once no products remain
    await request(server)
      .delete("/api/v1/admin/categories/burgers")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
  });

  it("aligns seeded catalog to 6 confirmed categories with legacySlug routing and blocks unpriced drafts until Admin sets INR prices", async () => {
    const server = app.getHttpServer();

    await seedMenuData({
      categoryModel: categoryModel as unknown as Model<CategoryDocument>,
      productModel: productModel as unknown as Model<ProductDocument>,
      groupModel: groupModel as unknown as Model<AddOnGroupDocument>,
      optionModel: optionModel as unknown as Model<AddOnOptionDocument>,
    });

    // Public sees the 6 confirmed business categories with itemCount=0 while prices are unapproved
    const pubCats = await request(server).get("/api/v1/menu/categories").expect(200);
    expect(pubCats.body.map((c: { name: string }) => c.name)).toEqual([
      "Breads",
      "Pizza",
      "Burger & Sandwich",
      "Rolls",
      "Snacks",
      "Shakes",
    ]);
    for (const c of pubCats.body) {
      expect(c.itemCount).toBe(0);
    }

    // Legacy frontend category slugs resolve cleanly to the 6 canonical categories
    const legacyBurgers = await request(server).get("/api/v1/menu/categories/burgers").expect(200);
    expect(legacyBurgers.body.slug).toBe("burger-and-sandwich");
    const legacyParathas = await request(server)
      .get("/api/v1/menu/categories/parathas")
      .expect(200);
    expect(legacyParathas.body.slug).toBe("breads");
    const legacyFries = await request(server).get("/api/v1/menu/categories/fries").expect(200);
    expect(legacyFries.body.slug).toBe("snacks");

    // Unpriced seeded drafts are completely hidden publicly
    const pubBeforePricing = await request(server).get("/api/v1/menu/products").expect(200);
    expect(pubBeforePricing.body.total).toBe(0);
    await request(server).get("/api/v1/menu/products/double-smash-melt").expect(404);

    // Admin cannot enable availability while priceApproved=false / price=null
    await request(server)
      .patch("/api/v1/admin/products/double-smash-melt/availability")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ available: true })
      .expect(400);

    // Admin sets real INR price & availability -> now visible via both canonical and legacy category filters
    const updatedProd = await request(server)
      .patch("/api/v1/admin/products/double-smash-melt")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ price: 299, available: true })
      .expect(200);
    expect(updatedProd.body).toMatchObject({
      price: 299,
      priceApproved: true,
      available: true,
      categoryId: "burger-and-sandwich",
    });

    const pubViaLegacyFilter = await request(server)
      .get("/api/v1/menu/products?category=burgers")
      .expect(200);
    expect(pubViaLegacyFilter.body.total).toBe(1);
    expect(pubViaLegacyFilter.body.items[0].slug).toBe("double-smash-melt");

    // Unpriced seeded add-on option also cannot be enabled until priced
    const seededOptionId = String(
      optionModel.items.find((o) => o.name === "Extra Aged Cheddar Slice")?._id,
    );
    await request(server)
      .patch(`/api/v1/admin/addons/options/${seededOptionId}/availability`)
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({ available: true })
      .expect(400);
  });
});
