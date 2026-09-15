import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { createCampaign, listTemplates } from "../lib/campaigns.server";
import { galleryItems } from "../lib/gallery";
import { embeddedRedirect } from "../lib/embedded-app.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await requireShop(request);
  return { templates: await listTemplates() };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await requireShop(request);
  const form = await request.formData();
  const templateId = String(form.get("templateId") || "");
  const templateName = String(form.get("templateName") || "New campaign");
  const campaign = await createCampaign({
    shopId: shop.id,
    templateId: templateId || null,
    name: templateName,
  });
  throw embeddedRedirect(request, `/app/campaigns/${campaign.id}`);
};

export default function CreateCampaignPage() {
  const { templates } = useLoaderData<typeof loader>();
  const gallery = galleryItems();

  return (
    <s-page heading="Create campaign">
      <s-link slot="breadcrumb-actions" href="/app/campaigns">
        Campaigns
      </s-link>
      <s-stack direction="block" gap="large">
        <s-section heading="Start from a template">
          <s-paragraph color="subdued">
            Thirty templates: six flows and five looks. Phone always comes after email.
          </s-paragraph>
          <s-grid gridTemplateColumns="repeat(2, 1fr)" gap="base">
            {gallery.map((item) => (
              <s-box
                key={item.id}
                padding="base"
                border="base"
                borderRadius="base"
              >
                <s-stack direction="block" gap="small">
                  {item.badge ? <s-text>{item.badge}</s-text> : null}
                  <img
                    src={item.skin.thumbnail}
                    alt=""
                    width={320}
                    height={200}
                    style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8 }}
                  />
                  <s-heading>
                    {item.skeleton.name} · {item.skin.name}
                  </s-heading>
                  <s-text color="subdued">{item.skeleton.description}</s-text>
                  <Form method="post">
                    <input type="hidden" name="templateId" value={item.id} />
                    <input
                      type="hidden"
                      name="templateName"
                      value={`${item.skeleton.name} · ${item.skin.name}`}
                    />
                    <s-button type="submit" variant={item.preselected ? "primary" : "secondary"}>
                      Use template
                    </s-button>
                  </Form>
                </s-stack>
              </s-box>
            ))}
            {templates.map((template) => (
              <s-box
                key={template.id}
                padding="base"
                border="base"
                borderRadius="base"
              >
                <s-stack direction="block" gap="small">
                  <s-heading>{template.name}</s-heading>
                  <s-text color="subdued">{template.description}</s-text>
                  <Form method="post">
                    <input type="hidden" name="templateId" value={template.id} />
                    <input type="hidden" name="templateName" value={template.name} />
                    <s-button type="submit" variant="primary">
                      Use template
                    </s-button>
                  </Form>
                </s-stack>
              </s-box>
            ))}
          </s-grid>
        </s-section>
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
