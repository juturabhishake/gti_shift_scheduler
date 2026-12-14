import { Save, Send } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export default function CreatePage() {
  return (
    <div className="@container/main flex-1 px-1.5 pt-1">
      <PageHeader
        title="Create Matrix"
        description="Draft a new product matrix definition."
      >
        <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs">
          <Save className="size-3.5" />
          Save Draft
        </Button>
        <Button size="sm" className="h-7 px-2.5 text-xs">
          <Send className="size-3.5" />
          Publish
        </Button>
      </PageHeader>

      <div className="mx-auto grid max-w-2xl grid-cols-1 gap-3">
        <Card className="gap-3 p-0 py-0">
          <CardHeader className="px-3 pt-3">
            <CardTitle className="text-xs font-semibold">Definition</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 px-3 pb-3">
            <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="name" className="text-xs">Matrix Name</Label>
                <Input id="name" className="h-7 text-xs" placeholder="e.g. Product Matrix — Core" defaultValue="Product Matrix — Core" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="owner" className="text-xs">Owner</Label>
                <Input id="owner" className="h-7 text-xs" placeholder="Assign owner" defaultValue="Abhishake Jutur" />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="version" className="text-xs">Version</Label>
                <Input id="version" className="h-7 text-xs" placeholder="v1.0.0" defaultValue="v2.4.0" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="status" className="text-xs">Status</Label>
                <select
                  id="status"
                  className="h-7 w-full rounded-md border bg-transparent px-2 text-xs focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-none"
                  defaultValue="staged"
                >
                  <option value="draft">Draft</option>
                  <option value="staged">Staged</option>
                  <option value="review">In Review</option>
                  <option value="published">Published</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="description" className="text-xs">Description</Label>
              <Textarea
                id="description"
                className="min-h-16 text-xs"
                placeholder="Describe the purpose and scope of this matrix"
                defaultValue="Core product matrix tracking release readiness across billing, data, and UX tracks."
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}