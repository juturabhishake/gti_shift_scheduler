import { Plus } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { matrixLists } from "@/lib/mock-data";

export default function AllListsPage() {
  return (
    <div className="@container/main flex-1 px-1.5 pt-1">
      <PageHeader
        title="All Lists"
        description="Every product matrix list across your workspace."
      >
        <Button size="sm" className="h-7 px-2.5 text-xs">
          <Plus className="size-3.5" />
          New List
        </Button>
      </PageHeader>

      <Card className="gap-2 p-0 py-0">
        <CardContent className="overflow-x-auto p-2.5">
          <table className="w-full min-w-[520px] text-xs">
            <thead>
              <tr className="border-b text-left text-[11px] text-muted-foreground">
                <th className="pb-1.5 pr-3 font-medium">List</th>
                <th className="pb-1.5 pr-3 font-medium">Owner</th>
                <th className="pb-1.5 pr-3 font-medium">Items</th>
                <th className="pb-1.5 pr-3 font-medium">Status</th>
                <th className="pb-1.5 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody>
              {matrixLists.map((list) => (
                <tr key={list.id} className="border-b transition-colors last:border-0 hover:bg-muted/40">
                  <td className="py-1.5 pr-3">
                    <span className="font-mono text-[10px] text-muted-foreground">{list.id}</span>
                    <p className="font-medium">{list.name}</p>
                  </td>
                  <td className="py-1.5 pr-3 text-muted-foreground">{list.owner}</td>
                  <td className="py-1.5 pr-3">
                    <Badge variant="secondary" className="text-[10px]">{list.items}</Badge>
                  </td>
                  <td className="py-1.5 pr-3">
                    <Badge variant={list.items > 30 ? "success" : "info"} className="text-[10px]">
                      {list.items > 30 ? "Active" : "In Review"}
                    </Badge>
                  </td>
                  <td className="py-1.5 text-[11px] text-muted-foreground">{list.updated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}