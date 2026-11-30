
from pydantic import BaseModel, Field

"""
旧写法需要用到：TypeVar和Generic

from typing import TypeVar, Generic

T = TypeVar("T")                                #造一个”类型占位符“对象

class PageResp[T](BaseModel, Generic[T]):       #声明”我接受一个类型参数“
    items: list[T]                              # 使用这个占位符

TypeVar：定义一个类型变量，用于在泛型类中表示未知的类型
Generic：定义一个泛型类，用于在类中使用未知的类型变量
PageResp[T]：定义一个分页响应参数，用于在分页查询时返回数据，T 表示分页数据的类型变量

"""



class PageReq(BaseModel):
    """ 分页请求参数 """
    page: int = Field(default=1, description="页码")
    page_size: int = Field(default=10, ge=10, le=200, description="每页数量")
    
    @property
    def offset(self)-> int:
        """ 计算偏移量，从数据库中查询时使用 """
        return (self.page - 1) * self.page_size

class PageResp[T](BaseModel):
    """ 分页响应参数 """
    total: int = Field(description="总条数")
    page: int = Field(description="当前页码")
    page_size: int = Field(description="每页数量")
    items: list[T] = Field(description="当前页数据")
